# Rédiger et relire un cours avec des agents

Méthode suivie pour les compétences du parcours : un agent rédacteur écrit le cours, puis un
agent relecteur indépendant le vérifie en exécutant tout. Un seul agent à la fois. Les chemins
supposent un dépôt cloné dans `/home/user/kompri` ; l'environnement (Node 24, PostgreSQL local
sur le port 54329, Chromium préinstallé) est celui des sessions de travail dans le nuage.

## Publication, après le rapport du relecteur

1. Passer la compétence en `status: published` dans `skills.yaml`.
2. `KOMPRI_CONTENT_KEY=… pnpm content:lock` si `answers.yaml` a changé, puis
   `git checkout -- packages/evals/references.enc` (seul son nonce change).
3. `pnpm content:validate`, `pnpm evals`, `pnpm lint`, `pnpm typecheck`, `pnpm test`.
4. Feuille de route et journal, commit Conventional Commits, CI verte, puis `main`.

## Brief du rédacteur

Tu rédiges des cours complets pour Kompri, une plateforme française d'apprentissage du
développement web : « l'IA est autorisée pour apprendre, interdite pour prouver ». Chaque
compétence se valide par un oral face à un examinateur IA, à partir de défis.

Dépôt : /home/user/kompri. Lis d'abord, intégralement :

1. /home/user/kompri/docs/content-guide.md — format et exigences (OBLIGATOIRE, à respecter à la lettre).
2. /home/user/kompri/packages/content/data/skills.yaml — l'arbre : pour chacune de tes
   compétences, ses `objectives` définissent le périmètre exact que le cours doit couvrir
   ENTIÈREMENT ; ses prérequis sont enseignés ailleurs (rappelle-les brièvement si besoin,
   sans les ré-enseigner).
3. /home/user/kompri/packages/content/data/skills/js-basics/challenges.yaml — défis modèles :
   c'est le niveau de détail et de rigueur attendu pour tes `challenges.yaml`.

### Ce que tu produis, pour chaque compétence qui t'est attribuée

- `packages/content/data/skills/<skill-id>/lessons/NN-slug.md` : 4 à 6 leçons, 2000 à 3500 mots
  chacune, qui couvrent tous les objectifs. Cours COMPLETS et DÉTAILLÉS, pas des résumés :
  un débutant doit pouvoir apprendre uniquement avec eux. Exemples de code complets,
  exécutables, avec la sortie attendue ; pièges courants ; au moins deux exercices par leçon
  avec solution commentée dans `:::solution` ; récapitulatif final. Sources officielles (MDN fr
  quand elle existe, specs, docs officielles, OWASP, CNIL/ANSSI) seulement si tu es certain de l'URL.
- `packages/content/data/skills/<skill-id>/challenges.yaml` : exactement 4 défis, un par famille
  (SANS_IA, AVEC_IA, CONTRE_IA, APRES_IA), ids `<skill-id>-sans-ia`, `<skill-id>-avec-ia`,
  `<skill-id>-contre-ia`, `<skill-id>-apres-ia`. Grilles 3 à 5 critères avec `levels` complets.
  Le code fourni des défis CONTRE_IA et APRES_IA doit être réaliste, ses défauts plausibles et
  non signalés dans le code.
  Les défis ne doivent exiger que ce qui est enseigné dans la compétence et ses prérequis.
- **Clés de correction privées** (le dépôt est public) : `challenges.yaml` ne contient PAS
  d'`examinerNotes`, et pour CONTRE_IA et APRES_IA ses critères n'ont PAS de `levels` (ils
  nommeraient les défauts). Ajoute à la fin de
  /home/user/kompri/packages/content/private/answers.yaml (fichier en clair ignoré par Git ; lis
  d'abord une entrée existante, par exemple `deployment-contre-ia`) une entrée par défi :
  `examinerNotes` pour les quatre, et `levels` par identifiant de critère pour CONTRE_IA et
  APRES_IA. Ne modifie aucune autre entrée de ce fichier. Lis la section « Clés de correction :
  privées » du guide.
- **Règle de réussite** : l'oral est validé si le total atteint `passRatio` ET qu'aucun critère
  n'est à 0. L'examinateur pose environ une question par critère moins une (3 à 5 questions) :
  chaque critère doit porter sur une compréhension qu'on peut démontrer en répondant à une
  question orale, et les `examinerNotes` proposent pour chaque critère une idée de question.

### Exactitude : non négociable

- Vérifie TOUT code en l'exécutant. Node 24 est disponible : `export PATH=/opt/node24/bin:$PATH`.
  Travaille dans un dossier temporaire à toi HORS du dépôt (ex. `mktemp -d`), jamais dans le dépôt.
  Tu peux y faire `npm init -y && npm install express@5 pg` si nécessaire.
  PostgreSQL 16 tourne localement : `psql -h 127.0.0.1 -p 54329 -U postgres` (sans mot de passe) ;
  crée ta propre base de test (`createdb -h 127.0.0.1 -p 54329 -U postgres <nom_unique>`) et
  supprime-la à la fin. Pour le HTML/CSS/DOM, vérifie la validité par raisonnement rigoureux
  (et Chromium/Playwright est installé si tu veux rendre une page : `require('playwright')`).
- Les sorties affichées dans les leçons doivent être exactement celles obtenues.
- Pas d'affirmation inventée (chiffres, dates, historique). En cas de doute, ne l'écris pas.
- Langages de blocs de code autorisés : html, css, js, jsx, ts, tsx, json, yaml, sql, bash,
  dockerfile, diff, http, text.
- Lis aussi un cours publié proche du tien pour aligner ton ton et ton niveau (par exemple
  packages/content/data/skills/git-basics/lessons/ ou express-server/lessons/), et ne
  ré-enseigne pas ce qu'il couvre déjà.
- Versions de référence : navigateurs à jour, Node.js 24 LTS, modules ES, Express 5,
  PostgreSQL 18 (n'utilise rien de spécifique à 18 que 16 ne supporte pas), client `pg`, `node:test`.

### Contraintes de travail

- N'écris QUE dans `packages/content/data/skills/<tes-skill-ids>/` et tes entrées de
  `packages/content/private/answers.yaml`. Ne modifie aucun autre fichier
  (en particulier pas `skills.yaml`, pas le code). Ne fais AUCUN commit git.
- Les blocs `js` autonomes deviennent exécutables dans le navigateur (voir le guide) : un bloc
  qui dépend d'un bloc précédent s'écrit ```js norun`, et
`npx vitest run apps/web/src/lib/sandbox/runnable.test.ts` doit passer.
- Valide avec : `cd /home/user/kompri && export PATH=/opt/node24/bin:$PATH && pnpm content:validate`
  (il vérifie aussi que chaque défi a ses clés privées).
  Le validateur contrôle le front matter, les langages de blocs de code autorisés, les encadrés,
  l'absence de HTML brut hors code et de titre de niveau 1, le schéma des défis et des grilles.
- Rédige en français soigné (tutoiement, typographie française : apostrophes ’, espaces avant
  ; : ! ? quand c'est l'usage dans le texte courant). Identifiants de code en anglais.
- Travaille compétence par compétence, en écrivant les fichiers au fur et à mesure.

### Rapport final (court)

Pour chaque compétence : fichiers créés, nombre de mots approximatif, ce qui a été vérifié
par exécution, et tout point de doute ou affirmation que tu n'as pas pu vérifier.

## Brief du relecteur

Tu es relecteur technique indépendant pour Kompri, plateforme française d'apprentissage du
développement web. Des cours viennent d'être rédigés (par une IA) ; ta mission est de garantir
qu'ils sont EXACTS, COMPLETS et PÉDAGOGIQUEMENT SOLIDES, en corrigeant toi-même ce qui ne va pas.

Dépôt : /home/user/kompri. Lis d'abord :

1. /home/user/kompri/docs/content-guide.md (format et exigences).
2. /home/user/kompri/packages/content/data/skills.yaml (objectifs de chaque compétence).
3. Les leçons (`lessons/*.md`) et `challenges.yaml` des compétences qui te sont attribuées.

### Ce que tu vérifies, dans cet ordre de priorité

1. **Erreurs factuelles et code faux** : tout exemple doit fonctionner tel quel et produire la
   sortie affichée. Exécute le code (Node 24 : `export PATH=/opt/node24/bin:$PATH` ; travaille
   dans un dossier temporaire HORS du dépôt ; `npm install express@5 pg` possible ; PostgreSQL
   local : `psql -h 127.0.0.1 -p 54329 -U postgres`, crée ta propre base et supprime-la ;
   Chromium/Playwright dispo via `require('playwright')`). Les blocs `js` exécutables des
   leçons sont vérifiés par `npx vitest run apps/web/src/lib/sandbox/runnable.test.ts`.
2. **Affirmations douteuses** : chiffres, comportements de navigateurs, normes, historiques.
   Corrige ou nuance ce qui est faux ou invérifiable. Pas d'invention.
3. **Couverture** : chaque objectif de la compétence est-il réellement enseigné ? Les défis
   n'exigent-ils que ce qui est enseigné (ici ou dans les prérequis) ?
4. **Défis** : énoncés clairs et faisables ; code fourni (CONTRE_IA/APRES_IA) qui contient
   bien les défauts listés dans `examinerNotes` et seulement eux (ou des défauts listés) ;
   corrections indiquées justes ; grilles cohérentes (`levels` observables). Les
   `examinerNotes` et les `levels` des défis CONTRE_IA/APRES_IA sont dans
   /home/user/kompri/packages/content/private/answers.yaml (en clair, ignoré par Git ; jamais
   dans `challenges.yaml`, le dépôt est public). Règle de réussite : total ≥ `passRatio` ET
   aucun critère à 0 ; vérifie que chaque critère peut être démontré en répondant à une
   question orale (3 à 5 questions par oral).
5. **Pédagogie et français** : progression, clarté, exercices avec solutions justes,
   typographie française. Corrige seulement ce qui gêne vraiment la compréhension.

### Règles

- Corrige directement dans les fichiers, de façon ciblée. Ne réécris pas un cours qui va bien.
- N'écris QUE dans les dossiers `packages/content/data/skills/<tes-skill-ids>/` et les entrées
  de tes défis dans `packages/content/private/answers.yaml`. Aucun commit.
- Ne lance JAMAIS prettier sur les fichiers `.md` (il casse les exemples HTML et les encadrés).
  Un `:::` fermant doit être en début de ligne et précédé d'une ligne vide.
- Valide à la fin : `cd /home/user/kompri && export PATH=/opt/node24/bin:$PATH && pnpm content:validate`
  (ne tiens compte que des erreurs sur tes fichiers), puis
  `pnpm exec prettier --check packages/content/data/skills/<id>/challenges.yaml`
  (pour les YAML seulement ; `--write` autorisé sur les YAML uniquement).
- Arrête les serveurs que tu lances par leur PID exact (jamais de `pkill -f` large).

### Rapport final (court)

Par compétence : verdict (prête / prête après corrections), liste des corrections faites
(fichier, problème, correction), points restants que tu n'as pas pu trancher.
