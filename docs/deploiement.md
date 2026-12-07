# Déploiement et exploitation

Ce document décrit la mise en production sur un serveur Linux avec Docker Compose. La
mise en ligne effective reste une décision du porteur du projet : hébergeur, nom de domaine,
fournisseur de modèle et mentions légales doivent être choisis et complétés avant.

## Architecture de production

```text
Internet ──HTTPS──> proxy inverse (Caddy, nginx…) ──> web :3000 (Next.js)
                                                         │ réseau interne
                                                         ▼
                                                    api :3001 (NestJS) ──> postgres :5432
```

- Seul le port web est publié, sur la boucle locale du serveur ; le proxy inverse termine
  TLS et le publie. L’API et PostgreSQL ne sont jamais exposés.
- Le navigateur ne parle qu’au serveur web : les actions serveur transmettent le jeton de
  session à l’API. Le cookie `kompri_session` est `HttpOnly`, `SameSite=Lax` et `Secure`.
- Les routes de connexion, d’inscription et d’envoi d’e-mails sont limitées par adresse de
  visiteur (`AUTH_LOGIN_LIMIT`, `AUTH_SIGNUP_LIMIT`, `AUTH_MAIL_LIMIT`). Le serveur web transmet
  à l’API l’adresse que le proxy HTTPS place dans `X-Forwarded-For` : servez donc toujours le
  site derrière le proxy fourni (Caddy remplace cet en-tête s’il vient du client). Sans proxy,
  toutes les requêtes portent l’adresse du serveur web et les limites s’appliquent au site
  entier. L’API ne doit jamais être exposée directement, puisqu’elle fait confiance à cet
  en-tête. Les compteurs vivent en mémoire d’un seul processus d’API.
- Avec un PostgreSQL géré plutôt que le conteneur fourni, l’extension `unaccent` doit être
  disponible (c’est le cas chez les principaux hébergeurs) : la migration `lesson_search`
  la crée pour la recherche dans les cours.
- Le conteneur `migrate` applique les migrations puis synchronise le contenu à chaque
  déploiement, avant le démarrage de l’API.

## Prérequis

- Docker Engine avec Compose v2, 2 Go de RAM au moins (le hachage scrypt utilise 128 Mo
  par connexion simultanée).
- Un nom de domaine et un proxy inverse HTTPS.
- Un compte chez le fournisseur de modèle choisi pour l’examinateur et sa clé.
  Vérifier les conditions d’hébergement et de conservation des données (voir la page de
  confidentialité, qui contient des champs à compléter).

## Première installation

```bash
git clone <dépôt> kompri && cd kompri
cp .env.production.example .env.production   # puis compléter, droits 600
docker compose -f compose.prod.yaml --env-file .env.production build
docker compose -f compose.prod.yaml --env-file .env.production up -d
docker compose -f compose.prod.yaml --env-file .env.production ps
```

`POSTGRES_PASSWORD` doit être long et aléatoire, sans caractère spécial d’URL (par exemple
`openssl rand -hex 32`) : il est inséré tel quel dans `DATABASE_URL`, où un `/` ou un `+` du
base64 casserait l’adresse.
Derrière un proxy d’entreprise qui inspecte TLS, ajouter au build
`--secret id=extra_ca,src=/chemin/ca.pem` (option du Dockerfile, sans effet sinon).

### Images

Le `Dockerfile` produit trois images :

| Image          | Contenu                                                                 | Utilisée par                   |
| -------------- | ----------------------------------------------------------------------- | ------------------------------ |
| `kompri-api`   | Sources de l’API et des paquets, dépendances de production seulement    | `api`, tâches                  |
| `kompri-web`   | Serveur Next.js autonome (`output: 'standalone'`) et fichiers statiques | `web`                          |
| `kompri-tools` | Espace de travail complet, CLI Prisma                                   | `migrate` (migrations et seed) |

Les conteneurs `migrate`, `api` et `web` tournent sous l’utilisateur `node`, avec un système
de fichiers en lecture seule, sans capacité Linux et sans élévation de privilèges ; seuls
`/tmp` et le cache de rendu du web sont inscriptibles (tmpfs). La CI construit les trois
images et les démarre avec ces restrictions (`scripts/smoke-images.sh`), sans appel à un
modèle.

### HTTPS intégré

Le compose inclut un proxy Caddy optionnel (profil `https`) qui obtient et renouvelle le
certificat automatiquement. Il suffit que le nom de domaine pointe vers le serveur et que les
ports 80 et 443 soient ouverts :

```bash
echo 'DOMAIN=kompri.example.fr' >> .env.production
docker compose -f compose.prod.yaml --env-file .env.production --profile https up -d
```

Pour utiliser un proxy existant à la place, omettre le profil et le faire pointer vers
`127.0.0.1:3000` (configuration dans `deploy/Caddyfile` pour exemple).

## Variables

| Variable                                          | Rôle                                                                              |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`                               | Mot de passe PostgreSQL, utilisé pour construire `DATABASE_URL`                   |
| `ORAL_QUESTION_COUNT`, `ORAL_ANSWER_SECONDS`      | Questions par oral (une de plus pour une grille de 5 critères), temps par réponse |
| `ORAL_LIMIT_PER_WINDOW`, `ORAL_WINDOW_HOURS`      | Quota d’oraux sur une fenêtre glissante                                           |
| `VALIDATION_DAYS`, `SESSION_DAYS`                 | Durée d’une validation et d’une session de connexion                              |
| `LLM_<USAGE>_PROVIDER`, `_MODEL`, tarifs          | Fournisseur et modèle par usage (voir `.env.example`)                             |
| `<FOURNISSEUR>_API_KEY`, `<FOURNISSEUR>_BASE_URL` | Clé et endpoint du fournisseur                                                    |
| `LLM_MONTHLY_BUDGET_USD`                          | Plafond mensuel de dépense IA estimée (voir ci-dessous)                           |
| `KOMPRI_CONTENT_KEY`                              | Déchiffre les clés de correction au seed ; obligatoire en production              |
| `WEB_PORT`                                        | Port publié sur la boucle locale (3000 par défaut)                                |
| `WEB_INSECURE_COOKIES=true`                       | Uniquement pour un essai local sans HTTPS                                         |

## Administrateurs et tâche quotidienne

Donner le rôle d’administrateur à un compte existant (accès aux réexamens) :

```bash
docker compose -f compose.prod.yaml --env-file .env.production run --rm api \
  node --import tsx src/jobs/make-admin.ts admin@example.fr
```

La tâche quotidienne envoie les rappels d’expiration et, si `INACTIVE_ACCOUNT_DAYS` est
défini, prévient les comptes inactifs 14 jours avant de les supprimer. Elle est idempotente.
La planifier une fois par jour sur le serveur (`crontab -e`) :

```text
17 4 * * * cd /srv/kompri && docker compose -f compose.prod.yaml --env-file .env.production run --rm api node --import tsx src/jobs/daily.ts >> /var/log/kompri-daily.log 2>&1
```

## Mise à jour

```bash
git pull
docker compose -f compose.prod.yaml --env-file .env.production build
docker compose -f compose.prod.yaml --env-file .env.production up -d
```

Les migrations sont appliquées par `migrate`. Une migration appliquée n’est jamais
réécrite. Le seed met à jour le contenu et archive ce qui a été retiré, sans rien effacer.

**Retour arrière** : revenir au commit précédent et reconstruire. Si la version annulée
contenait une migration, restaurer la sauvegarde prise juste avant la mise à jour : les
migrations ne sont pas réversibles automatiquement.

## Sauvegardes

Le service `backup` de `compose.prod.yaml` exécute `deploy/backup.sh` : un fichier
`backups/kompri-<date>.dump` par jour, au format de `pg_dump --format=custom`, conservé
`BACKUP_DAYS` jours (30 par défaut, durée annoncée dans la politique de confidentialité).
La première sauvegarde part dès le démarrage du service, donc avant les migrations : à la
première installation elle est presque vide (moins d’un kilo-octet), et lors d’une mise à jour
elle conserve l’état d’avant migration.
Une sauvegarde manquée n’arrête pas le service et n’écrit aucun fichier partiel ; surveillez
la ligne `backup written` dans `docker compose -f compose.prod.yaml logs backup`.

Restent à faire par l’exploitant : chiffrer et copier `backups/` hors du serveur (les copies
distantes doivent respecter la même durée), et tester régulièrement une restauration :

```bash
docker compose -f compose.prod.yaml exec -T postgres \
  pg_restore -U kompri -d kompri --clean --if-exists < kompri-AAAA-MM-JJ.dump
```

Les sauvegardes contiennent des données personnelles : leur durée de conservation doit
figurer dans la politique de confidentialité.

## Supervision

- Santé : `GET /health` de l’API (vérifie PostgreSQL) et les `HEALTHCHECK` des images ;
  `docker compose ps` affiche l’état.
- Journaux : `docker compose logs -f api web`. L’API écrit une ligne JSON par requête
  (méthode, route, statut, durée) et une ligne par appel au modèle (usage, modèle, durée,
  tokens, coût estimé, statut). Aucun contenu d’échange, corps de requête ni identité n’y
  figure.
- Coûts : additionner `estimatedCostUsd` des lignes LLM ; fixer des plafonds de dépense
  chez le fournisseur.

## Sécurité

- En-têtes appliqués par le web en production : CSP restrictive, HSTS, `X-Frame-Options`,
  `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- Mots de passe hachés avec scrypt (N = 2^17, r = 8, p = 1), verrouillage de 15 minutes
  après 5 échecs. Sessions aléatoires de 256 bits, stockées sous forme de condensat.
- `pnpm audit --prod` doit être propre avant chaque mise en production.
- Les conteneurs s’exécutent avec l’utilisateur non privilégié `node`.

## Avant l’ouverture au public

- [ ] Compléter les mentions légales et la politique de confidentialité (champs entre crochets).
- [ ] Choisir et contractualiser le fournisseur de modèle ; mesurer l’examinateur avec
      `pnpm evals:live` sur des références relues par des humains.
- [ ] Faire relire les cours par des formateurs (contenus marqués « relecture en attente »).
- [ ] Mettre en place sauvegardes, supervision et alertes.

## Budget de l’IA

Chaque appel payant ajoute son coût estimé (jetons × tarifs `LLM_*_USD_PER_MILLION`) à la
table `LlmMonthlySpend`, par mois civil UTC. Quand `LLM_MONTHLY_BUDGET_USD` est atteint,
l’API refuse les nouveaux oraux et les messages au tuteur (`503 llm_budget_exhausted`) jusqu’au
mois suivant. Chaque oral en cours garde une réserve (`LLM_ORAL_RESERVE_USD`, 0,10 $ par
défaut) : un nouvel oral n’est accepté que si la dépense du mois, plus la réserve de chaque oral
en cours et la sienne, reste sous le plafond, et ce contrôle est fait sous verrou au moment où
l’oral est créé. Un oral commencé va jusqu’à sa notation, avec un seul appel au modèle à la fois
et un nombre de notations borné. Le dépassement est donc limité à l’écart entre la réserve et
le coût réel des oraux en cours. Les administrateurs voient la dépense du mois dans les
statistiques.

Ce plafond repose sur une estimation : réglez aussi une limite de dépense mensuelle dans la
console du fournisseur, qui reste la seule garantie stricte.
