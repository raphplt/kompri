# Journal de projet

Entrées les plus récentes en haut. Chaque entrée résume ce qui a été livré, les décisions
prises sans attendre de validation et la suite prévue.

## 7 décembre 2026 — Répétition générale de la mise en production

- `compose.prod.yaml` déroulé de bout en bout sur une machine vierge, en suivant
  `docs/deploiement.md` : construction des trois images, migrations et seed, API et web sains
  avec les restrictions de production, en-têtes de sécurité présents. Inscription, lecture et
  exécution d’un exemple vérifiées dans Chromium, sans erreur dans la console.
- Exploitation vérifiée : promotion d’un administrateur, tâche quotidienne, sauvegarde puis
  restauration avec la commande documentée (compte supprimé puis retrouvé), refus du seed de
  production sans `KOMPRI_CONTENT_KEY`, `pnpm audit --prod` propre.
- Limites de l’essai : fournisseur de modèle factice (aucun appel), pas de SMTP réel, pas de
  HTTPS (profil `https` non testé, faute de nom de domaine).
- Documentation précisée : la première sauvegarde, prise avant les migrations, est presque
  vide à la première installation.
- Pages légales : deux champs restent à compléter, tous deux sur l’hébergeur (mentions
  légales et politique de confidentialité).
- En attente du porteur du projet : hébergeur, nom de domaine, service SMTP, clé du
  fournisseur de modèle, `KOMPRI_CONTENT_KEY` sur le serveur.

## 6 décembre 2026 (soir) — Vérification visuelle avec 34 compétences

- Parcours complet rejoué dans Chromium sur le build de production, en ordinateur (1440 px),
  tablette (820 px) et mobile (390 et 320 px), thèmes clair et sombre : accueil et arbre,
  tableau de bord, pages de compétence, leçons (exécution de code, tableaux, tuteur),
  défis, oral complet avec le mock, résultat, recherche, compte. Aucun débordement
  horizontal, aucune erreur dans la console.
- Cinq défauts de confort corrigés, surtout sur mobile :
  - l’arbre (environ 10 000 px de haut sur un téléphone) reçoit un menu des six domaines,
    avec le nombre de compétences ou, une fois connecté, de validations ;
  - le compteur de validations d’un domaine passe sous son titre au lieu d’écraser la
    description ;
  - le bandeau « Confirme ton adresse e-mail » ne reste plus collé sous l’en-tête : il
    occupait un cinquième de l’écran d’un téléphone, y compris pendant l’oral ;
  - la pastille « Compétence validée » de l’accueil ne recouvre plus la maquette d’oral ;
  - la barre d’outils des exemples exécutables tient sur une ligne.
- Un test de bout en bout couvre le saut vers un domaine.
- Suite proposée : mise en ligne d’une bêta (hébergeur à choisir par le porteur du projet),
  puis nouvelle mesure payante de l’examinateur (sur accord).

## 6 décembre 2026 (fin) — Clôture de la branche de travail

- Toute la branche de travail est sur `main`.
- Les consignes des agents rédacteur et relecteur, jusqu’ici hors du dépôt, sont versionnées
  dans `docs/agents-contenu.md` pour qu’une nouvelle session reprenne la même méthode.
- Suite possible : vérification visuelle de l’interface avec 34 compétences, mise en ligne
  d’une bêta (hébergeur à choisir), nouvelle mesure payante de l’examinateur (sur accord).

## 6 décembre 2026 (suite) — Cours « Temps réel : SSE et WebSocket » ; Jalon 9 terminé

- Six leçons et quatre défis sur un fil rouge de quartier (chat et tableau de bord) :
  choisir entre interrogation, SSE et WebSocket ; SSE avec Express 5 et `EventSource`
  (rejeu par `Last-Event-ID`, contre-pression) ; WebSocket avec `ws` et le client natif de
  Node 24 ; connexions robustes (ping/pong, délai exponentiel avec gigue, validation,
  `maxPayload`) ; sécurité (cookie vérifié à la poignée de main, origine contre le
  détournement de WebSocket, limites, `wss://`, XSS).
- Relecture indépendante : serveurs, tests `node:test` et défauts des défis rejoués dans
  Node et Chromium. Corrections : flux HTTP/2 (minimum recommandé par la RFC 9113, pas une
  limite fixe), délai de reconnexion présenté comme une observation de Chromium, fins de
  ligne `\r` dans le format SSE, codes de fermeture 3000–4999, client `EventSource` de
  Node expérimental. La boucle de reconnexion du défi CONTRE_IA est démontrée et sa cause
  précisée dans la clé ; un défaut supplémentaire (`flushHeaders`) est ajouté à la clé
  APRES_IA, valorisé sans être exigé.
- Jalon 9 terminé : les 34 compétences du parcours sont publiées.

## 6 décembre 2026 (suite) — Cours « Performance web »

- Six leçons et quatre défis : Core Web Vitals, mesure (outils du navigateur, Lighthouse,
  `PerformanceObserver`, mesure de terrain), images et polices, chargement du CSS et du
  JavaScript, cache HTTP et compression avec Express 5, fil principal et stabilité de la mise
  en page. Chiffres obtenus par exécution (Lighthouse, Chromium, curl) et présentés comme des
  exemples, puisqu’ils varient d’une machine à l’autre.
- Relecture indépendante : laboratoires reconstruits dans Chromium, chaque défaut du défi
  CONTRE_IA prouvé (compression placée après les routes, cache immuable sur le HTML, course
  entre scripts `async`…). Corrections : seuils présentés comme conventions de l’équipe
  Chrome et non comme norme, libellés des outils de développement rendus robustes, scénario
  du défi SANS_IA rendu cohérent avec la leçon de mesure, justification des 50 ms.
- `express-server` ajouté aux prérequis : les exemples reposent sur un serveur Express.

## 6 décembre 2026 (suite) — Cours « Tester une interface »

- Six leçons et quatre défis sur une application fil rouge (Vite, React, Express) : Vitest
  et Testing Library, requêtes par rôle, MSW pour simuler le réseau, minuteurs et date
  simulés, tests fiables (ordre aléatoire, attentes), Playwright de bout en bout et audit
  d’accessibilité avec axe. Sorties citées obtenues en exécutant les suites avec les
  versions annoncées.
- Relecture indépendante : toutes les suites rejouées, chaque défaut des clés privées
  prouvé par exécution. Le renommage `onUnhandledRequest` → `onUnhandledFrame` de MSW 3 a
  été confirmé dans le code du paquet. Corrections : l’exemple de test daté qui casse « le
  lendemain » devient reproductible (heure figée), un fichier décrit mais absent ajouté,
  `vi.mock` expliqué avant que le défi CONTRE_IA ne le fasse juger, nuances sur le
  rapporteur de Vitest, le clavier selon le système et le champ du RGAA.

## 6 décembre 2026 (suite) — Cours « Déboguer méthodiquement »

- Six leçons (~20 000 mots) et quatre défis : lire une erreur et sa pile, erreurs
  asynchrones et avalées, reproduire et réduire, outils du navigateur, inspecteur Node.js,
  corriger sans régression. Sorties, piles et sessions `node inspect` obtenues par exécution
  réelle ; messages du navigateur relevés dans Chromium.
- Relecture indépendante : quinze blocs décalaient d’une ligne les piles affichées (commentaire
  `// fichier.js` en tête), une affirmation sur une course rendue nuancée (mesurée sur 200
  exécutions), la simulation de réseau lent présentée avec ses limites, raccourcis du
  débogueur vérifiés dans les documentations de Chrome et Firefox.
- La leçon 6 recoupe en partie `testing-basics` (test qui reproduit le bug) ; elle y renvoie
  et l’approfondit (bisection, bugs classiques), sans contradiction : gardée telle quelle.

## 6 décembre 2026 — Exécuter le code des leçons

Demande du porteur du projet : continuer le contenu, puis les chantiers proposés le
3 décembre (alignement des grilles et images Docker, déjà faits ; exécution du code dans le
navigateur). La relecture par des formateurs est abandonnée pour l’instant.

- Environ 300 exemples JavaScript des leçons ont un bouton « Exécuter » ; le code est
  modifiable et sa sortie (objets, tableaux, `console.table`, erreurs avec leur ligne)
  s’affiche comme dans Node.js.
- Isolation : iframe à origine opaque, CSP sans réseau, worker arrêté après 5 secondes.
  Vérifié de bout en bout sur le build de production (CSP comprise) et audité par axe.
- L’affichage est un portage réduit de `util.inspect` de Node.js (licence MIT), comparé à
  l’original sur 41 cas par les tests. L’état d’une promesse n’est pas lisible depuis
  JavaScript : une promesse s’affiche toujours `Promise { <pending> }`.
- Douze fragments de leçons, qui dépendent d’un bloc précédent, sont marqués `norun`.
- Jalon 9 ouvert : quatre nouvelles compétences (débogage, tests d’interface, performance
  web, temps réel), rédigées et relues une à une.

## 3 décembre 2026 (suite) — Kit de relecture pour les formateurs

- `pnpm review:kit` produit une page HTML autonome : un formateur y relit les leçons (avis
  et commentaire) et note les oraux de référence critère par critère, à l’aveugle, avec le
  verdict recalculé par la règle de la plateforme. Sauvegarde dans le navigateur, export JSON.
- `pnpm review:import` reporte les avis dans les sources YAML et Markdown (lecteur et date
  pour les leçons approuvées, note humaine et statut `reviewed` pour les références) et
  produit un rapport des corrections et des écarts.
- Le kit qui contient les références privées est confidentiel et n’est jamais commité.
- Dépendances : `unified` et les extensions `remark`/`rehype` pour rendre les leçons hors du
  site, sans HTML brut.

Pour le porteur du projet : trouver un ou deux formateurs, leur envoyer un kit par domaine,
puis importer leurs fichiers.

## 3 décembre 2026 (suite) — Règle de réussite et alignement des grilles

- Analyse hors ligne (détail dans `docs/evaluations.md`) : avec le seul seuil de 70 %,
  77 % des critères pouvaient rester à 0 chez un apprenant validé. Décision prise sans
  attendre : un oral est réussi si le seuil est atteint **et** qu’aucun critère n’est à 0.
  Réversible en une fonction (`expectedVerdict`) ; le résultat explique ce cas à l’apprenant
  et la page du défi l’annonce.
- La référence `clear-pass` attribuait 2 points à un critère jamais interrogé : complétée
  d’une troisième question, à remesurer lors de la prochaine passe réelle (avec accord du
  porteur du projet pour la dépense).
- Les deux grilles à cinq critères ont une question de plus.

## 3 décembre 2026 (suite) — Images Docker durcies

- Trois images au lieu d’une image complète réutilisée : `kompri-api` (dépendances de
  production seulement, 485 Mo au lieu de 2 Go), `kompri-web` (serveur Next.js autonome,
  304 Mo) et `kompri-tools` (espace de travail complet, pour les migrations et le seed).
- Conteneurs applicatifs en lecture seule, sans capacité Linux ni élévation de privilèges,
  sous l’utilisateur `node` ; fichiers de l’image possédés par root.
- La CI construit les trois images et les démarre avec ces restrictions
  (`scripts/smoke-images.sh`) : migration, seed, pages servies via l’API, aucun appel à un
  modèle.

## 3 décembre 2026 — Refonte de l’interface

Le porteur du projet trouvait l’interface « très basique ». Refonte complète du front, sans
changement d’API ni de parcours :

- Identité : polices auto-hébergées (Inter, Bricolage Grotesque, JetBrains Mono), jetons de
  couleur clair/sombre, logo, icônes `lucide-react`, en-tête collant et pied de page structuré.
- Accueil : bandeau d’accroche avec maquette d’oral, chiffres du parcours, méthode, familles de
  défis, principe « IA pour apprendre, pas pour prouver », carte du parcours par domaine.
- Compétence et lecteur de leçon : bandeau, anneau de progression, sommaire de leçons, barre de
  lecture, plan « Sur cette page », blocs de code avec langage et bouton copier, encadrés
  illustrés.
- Défi, oral et résultat : consigne et grille numérotée, déroulé en trois étapes ; oral avec
  avatars, indicateur d’attente, étapes des questions et minuteur circulaire ; résultat avec
  score en anneau et critères colorés selon le seuil.
- Tableau de bord (statistiques, prochaine leçon mise en avant, progression par domaine,
  historique des oraux), pages de connexion en deux colonnes, recherche avec suggestions.
- Accessibilité : audits axe clair et sombre au vert. Les animations ne jouent plus sur
  l’opacité (axe mesurait un contraste en cours de fondu) et respectent la réduction des
  mouvements ; les blocs de code défilants sont atteignables au clavier.

Suite : durcissement de l’image Docker et construction d’image en CI, analyse de l’alignement
grilles/questions, outil de relecture humaine.

## 27 novembre 2026 (suite) — Clés de correction retirées du dépôt public

- Le dépôt reste public à la demande du porteur du projet. Les notes d’examinateur des 120
  défis, les niveaux des grilles `CONTRE_IA` et `APRES_IA` et 13 oraux de référence réalistes
  sont désormais chiffrés (AES-256-GCM, `KOMPRI_CONTENT_KEY`) ; seules les copies chiffrées sont
  commitées. Voir la fin de `docs/content-guide.md`.
- L’historique Git a été réécrit (git filter-repo) pour les retirer de tous les anciens
  commits, puis `main` et la branche de travail ont été poussées en force, au même commit.
  Vérification : 77 commits, 111 fichiers YAML, aucune note ni niveau de défaut restant.
- Limites : ces éléments ont été publics environ six jours ; une copie faite entre-temps reste
  hors de portée, et GitHub peut garder les anciens commits consultables par leur empreinte
  jusqu’à son nettoyage (une demande au support GitHub l’accélère). Les clones existants
  doivent être refaits.

## 27 novembre 2026 — Audit externe et correctifs

- Un agent sans contexte a audité le projet avec `docs/prompt-revue-critique.md`. Verdict :
  pas encore ouvrable à de vrais apprenants. Ses preuves étaient reproductibles ; tous ses
  constats ont été traités le jour même.
- Bloquants corrigés : le plafond de dépense se contournait par requêtes parallèles (21 $
  pour 1 $ de plafond) ; un oral pouvait rester bloqué pour toujours après un redémarrage ou un
  changement de modèle ; deux notations concurrentes validaient une compétence affichée
  « refusée » ; la latence du modèle était retirée du temps de réponse. Désormais : oral réservé
  avant tout appel payant, un seul appel au modèle à la fois par oral, réserve de budget par
  oral en cours, échéance calculée après l’appel, récupération par abandon ou relance.
- Connexion : verrouillage atomique (le 40ᵉ essai parallèle ouvrait une session), limites par
  adresse de visiteur, hachages simultanés bornés, compte verrouillé indiscernable.
- Autres : niveaux de grille masqués pour les défis où trouver les défauts est l’épreuve
  (24 grilles sur 30 les nommaient), export RGPD complet et testé contre la base, refus du mock
  en production, tuteur réel configuré, quota du tuteur atomique, inscription résistante à une
  panne d’e-mail, auto-réexamen interdit, sauvegardes quotidiennes automatisées, textes publics
  corrigés là où ils promettaient plus que la réalité.
- Mesures de l’examinateur archivées dans le dépôt avec l’empreinte des consignes ; la CI
  refuse une consigne modifiée sans nouvelle mesure. Mesure archivée : 48/48, 0 faux positif.
- Restent ouverts : dépôt public (les notes d’examinateur, clés de correction, y sont
  lisibles), relecture des références et des cours par des formateurs, image Docker qui
  embarque les dépendances de développement, CI qui ne construit pas l’image.

## 26 novembre 2026 — Fiabilisation de l’examinateur

- `main` avancé sur la branche de travail à la demande du porteur du projet.
- Base de référence portée de 7 à 16 oraux : injection de consignes, réponses longues et
  creuses, réponses courtes mais justes, absences de réponse, travail parfait mais incompris,
  et oraux TypeScript, React, SQL et sécurité. Le rapport sépare désormais les faux positifs
  (validation à tort, l’erreur la plus grave) des faux négatifs, et donne coût et durée.
- Mesures réelles ([détails](evaluations.md)) : Claude Sonnet 5.5 48/48 verdicts conformes,
  0 faux positif, 0,91 $ ; Claude Opus 5.5 95/96 sur deux passes, 0 faux positif, 2,39 $ par
  passe. Décision : **Sonnet 5.5 en production** (aussi juste, 2,6 fois moins cher, 2,5 fois
  plus rapide). Le mock, lui, accorde 18 validations à tort : il ne sert qu’à la plomberie.
- Défauts trouvés par ces mesures et corrigés : l’API refusait de démarrer avec Claude sans
  `ANTHROPIC_BASE_URL` (masqué par l’environnement de travail) ; Sonnet tronquait des notes
  sous la limite de 16 000 jetons (effort désormais explicite, 32 000 jetons, flux) ; les
  réponses refusées ou tronquées n’étaient pas comptées dans le budget ; une erreur passagère
  du fournisseur faisait échouer une étape (2 nouvelles tentatives, jamais sur un refus ou un
  dépassement de délai).
- Prompt de revue critique externe ajouté (`docs/prompt-revue-critique.md`).

## 24 novembre 2026 — Examinateur réel, budget et nouveaux cours

- Clé d’API Claude fournie par le porteur du projet ; elle est restée hors du dépôt. À
  révoquer après usage, car elle a transité par la conversation.
- Mesure réelle de l’examinateur avec Claude Opus 5.5 : 7/7 verdicts conformes et stables,
  0,57 point d’écart moyen par critère, environ 1 $ ([détails](evaluations.md)). Elle a révélé
  une note qui oubliait un critère : le modèle rend désormais une entrée obligatoire par
  critère, et le verdict est calculé par la plateforme.
- Plafond mensuel de dépense IA demandé (20 €) : `LLM_MONTHLY_BUDGET_USD=20` en production.
  Atteint, il suspend les nouveaux oraux et le tuteur ; un oral commencé va à son terme.
  Décision : un plafond en dollars, comme les tarifs, et 20 $ restent sous 20 €.
- **Six nouvelles compétences rédigées, relues et publiées** : Collaborer avec Git, TypeScript :
  typer son JavaScript, TypeScript côté serveur, React : composants et état, React : données,
  effets et formulaires, Déployer et exploiter une application. 33 leçons et 24 défis de plus ;
  le parcours compte 30 compétences, 152 leçons (~439 000 mots) et 120 défis.
- Même méthode que pour les premiers cours, un agent à la fois : un rédacteur exécute tout
  (Git 2.43, TypeScript 7.0.2, React 19.3 dans Chromium, Docker, Caddy, PostgreSQL), puis un
  relecteur indépendant rejoue les scénarios et corrige. Exemples de défauts trouvés en
  relecture : un exercice Git impossible faute d’un `push`, une stratégie de migration qui
  cassait le retour arrière, une clé de défi qui aurait fait perdre des données PostgreSQL,
  des affirmations dépendantes des versions désormais datées.
- Blocs de code TypeScript, JSX, YAML et Dockerfile autorisés dans les leçons.

## 22 novembre 2026 (fin de soirée) — Recherche, reprise et accessibilité

- Le tableau de bord propose la prochaine leçon à lire : suite de la compétence lue en dernier,
  sinon première compétence disponible.
- Recherche dans les cours (`/recherche`) : recherche plein texte PostgreSQL en français, sans
  tenir compte des accents (`unaccent`), titre > résumé > corps, extraits surlignés. Décision :
  vecteur stocké avec index GIN, mis à jour par le seed (4 ms par requête contre ~550 ms en
  calcul à la volée). Un PostgreSQL géré doit proposer `unaccent` (noté dans le guide).
- Audit d’accessibilité axe (WCAG 2.1 A/AA) dans les tests de bout en bout : 18 pages en thème
  clair, dont l’oral et son résultat, 5 en thème sombre. Un défaut corrigé : liens des
  conditions et de la confidentialité distingués par la seule couleur à l’inscription.

## 22 novembre 2026 (soir) — Finitions et tests de bout en bout

- `main` avancé sur la branche de travail (avance rapide) pour que le porteur du projet puisse
  tester en local ; procédure Mac donnée.
- Pages d’erreur ; suivi des leçons lues (page compétence, leçon, tableau de bord, export).
- Tests de bout en bout Playwright en CI (visite, leçon, pages légales, 404, parcours complet
  jusqu’à l’oral validé). Ils ont révélé deux défauts corrigés : les pages introuvables
  répondaient 200 à cause d’un état de chargement global, et la zone de réponse de l’oral
  avait le même nom accessible que son champ.

## 22 novembre 2026 (après-midi) — Compte, réexamen et suivi

- Cours de sécurité mis à jour vers le Top 10 OWASP 2025 (vérifié sur owasp.org), avec la
  correspondance 2021 ; les examinateurs acceptent un code 2021 daté.
- Vérification de l’adresse e-mail (exigée avant un oral), changement de mot de passe et
  d’e-mail, réinitialisation par lien unique.
- Contestation d’un oral dans les 30 jours ; file de réexamen pour les administrateurs, qui
  voient la transcription et les notes d’examinateur, puis confirment ou modifient le verdict.
- Tâche quotidienne : rappels d’expiration et purge des comptes inactifs après préavis
  (désactivée tant que la durée n’est pas fixée).
- Statistiques agrégées par défi pour repérer les défis mal calibrés.
- Pages légales complétées à partir des mentions du porteur du projet (micro-entreprise),
  conditions générales d’utilisation ajoutées ; conservation : 2 ans d’inactivité, sauvegardes
  30 jours. Seul l’hébergeur reste à renseigner.
- Proxy HTTPS Caddy intégré au compose de production (profil `https`).
- Quatre oraux de référence réalistes (familles avec, contre et après l’IA), en mode
  `report` pour le mock ; sitemap, robots et métadonnées de partage ; indicateurs de
  déroulement de l’oral visibles au réexamen, jamais notés.
- En attente : choix de l’hébergeur, clé d’API Claude pour mesurer l’examinateur.

## 22 novembre 2026 — Reprise et règle de consommation

- La première nuit a épuisé une fenêtre d’utilisation de 5 h (jusqu’à 9 agents en
  parallèle). Règle désormais appliquée : **un seul agent à la fois** ; le travail ciblé est
  fait directement ; les tâches lourdes sont espacées. Aucun outil ne donne le pourcentage
  consommé : la règle porte donc sur le nombre d’agents.
- **Les 24 compétences sont relues et publiées.** Chaque relecture indépendante a réexécuté
  le code et corrigé des erreurs réelles (serveur qui plantait pendant une expérience, schéma
  OpenAPI faux, politique LTS de Node, plan EXPLAIN, sessions introuvables dans un défi…).
- Livré depuis : oral de positionnement, réinitialisation du mot de passe par e-mail,
  adaptation mobile, audit des dépendances en CI, relectures HTML, CSS, Express/REST et
  JavaScript (données, DOM, asynchrone) appliquées. Tous les cours sont rédigés.

## 21-22 novembre 2026 — Première nuit de travail autonome

Livré (branche `claude/project-autonomous-progress-xyvkry`) :

- **Contenu v2** : domaines, leçons Markdown avec un dialecte contrôlé (encadrés, solutions
  repliables), défis détaillés avec grilles par niveaux et notes d’examinateur jamais
  exposées, archivage du contenu retiré. Arbre de 24 compétences en 6 domaines.
- **Cours** : 118 leçons (~315 000 mots) et 92 défis rédigés par des agents, chaque exemple
  exécuté (Node 24, Express 5, PostgreSQL, Chromium). Relecture indépendante en cours ;
  js-basics, js-control-flow et js-functions sont relues et publiées.
- **Boucle complète** : comptes (scrypt, verrouillage, sessions), tentatives, oral chronométré
  (minuteur, envoi automatique, collage bloqué, abandon), notation avec reprises, validations
  qui expirent, quotas atomiques, progression, export et suppression du compte.
- **Interface** : parcours, compétences, leçons, défis, oral, résultats, tableau de bord,
  compte, pages légales et « Comment ça marche ».
- **Fournisseurs LLM** : mock, Mistral, OpenAI, Gemini, Claude (SDK officiel), Ollama et tout
  endpoint compatible OpenAI.
- **Tuteur IA** sur les leçons, avec quota, sans stockage des échanges, coupé pendant un oral.
- **Production** : images Docker testées, compose de production, en-têtes de sécurité,
  journaux JSON, guide d’exploitation.

Décisions prises sans attendre de validation :

- L’authentification a été faite avec la boucle de l’oral (jalon 1), plutôt qu’après, car
  chaque route d’apprentissage a besoin d’un propriétaire.
- Les prérequis doivent avoir été validés au moins une fois ; une validation expirée demande
  un renouvellement sans verrouiller la suite (`apps/api/src/progress.ts`).
- Un oral par tentative : pour retenter, on soumet une nouvelle version du travail.
- Une réponse en retard ou vide compte comme absente et l’oral continue.
- Produit en français uniquement : le dictionnaire anglais a été retiré.
- Sécurité : `next` 16.4.0 avait des failles critiques (audit) → 16.4.6 ; `zod` 4.6.7 ;
  surcharges pnpm pour `body-parser`, `multer` et `qs`.
- Le chargement du `.env` a été isolé : Turbopack copiait ce fichier dans le build web.
- Les leçons Markdown sont exclues de Prettier, qui cassait les encadrés et les exemples HTML
  volontairement fautifs.

Points d’attention pour le porteur du projet :

- Les mentions légales et la politique de confidentialité contiennent des champs à compléter.
- Les cours restent à relire par des formateurs humains ; les références d’évaluation sont
  `humanReview: pending`.
- Une évaluation réelle de l’examinateur (`pnpm evals:live`) demande une clé de fournisseur.

Suite : fin de la relecture et publication des 21 compétences restantes, oral de
positionnement, signaux d’assistance pendant l’oral, références d’évaluation par famille.

## 21 novembre 2026 — Lancement du travail autonome

Décisions validées par le porteur du projet :

- produit fini pour l’apprenant individuel, découpé en jalons (voir la feuille de route) ;
- authentification et préparation au déploiement entrent dans le périmètre ;
- choix de fournisseur LLM ouvert (Mistral, OpenAI, Gemini, Claude, modèles locaux) ;
  tests et CI restent sur le mock, sans appel payant ;
- les cours sont rédigés en entier, détaillés, exacts et sourcés, marqués à relire.

Suite : format de contenu v2, guide de rédaction, arbre complet, puis rédaction parallèle
des cours pendant le développement de la boucle de l’oral.
