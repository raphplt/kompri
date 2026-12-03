# Mesures de l’examinateur

`pnpm evals:live` fait noter chaque oral de référence (`packages/evals/references`) trois fois
par le modèle configuré et compare le résultat aux notes attendues. Les références sont
`humanReview: pending` : elles ont été écrites par l’équipe, pas relues par des formateurs.
Ces mesures disent donc si le modèle s’accorde avec ces références, pas s’il est fiable au
sens d’une évaluation humaine.

## Règle : toute consigne mesurée, toute mesure archivée

Depuis le 27 novembre 2026, `pnpm evals:live` archive son rapport dans
`packages/evals/reports/` (métriques et identifiants de références, aucune transcription),
avec l’empreinte des consignes de l’examinateur. Un test de la CI échoue si les consignes ne
correspondent plus au dernier rapport archivé : modifier une consigne impose une nouvelle
mesure réelle. La sonde des questions (`pnpm evals:questions`) est archivée avec les références
privées chiffrées, car ses questions visent les défauts à trouver.

## Relecture humaine des références

Le kit de relecture (`pnpm review:kit`, voir `docs/content-guide.md`) fait noter les oraux de
référence par un formateur, à l’aveugle : la note attendue n’est pas affichée. L’import
remplace la note de l’équipe par celle du formateur, marque la référence
`humanReview: reviewed` et liste les écarts. Le désaccord entre l’équipe et un formateur est
lui-même une mesure : une référence dont le verdict change était une mauvaise référence.
Seules les références `reviewed` mesurent une fiabilité au sens d’une évaluation humaine ;
les rapports indiquent le statut de chaque référence.

## 3 décembre 2026 — Alignement des grilles et des questions (analyse sans appel)

Analyse hors ligne des 120 grilles et du dernier rapport réel, sans nouvel appel payant.

- Règle de réussite trop lâche : avec « 70 % des points », 345 critères sur 446 pouvaient
  rester à 0 sans empêcher la validation, et dans 80 grilles sur 120 n’importe quel critère
  pouvait être absent (par exemple les injections dans un défi de sécurité). Nouvelle règle,
  calculée par la plateforme : seuil atteint **et** aucun critère à 0. Les consignes envoyées
  au modèle ne changent pas (même empreinte) ; l’écran de résultat explique ce cas.
- Effet sur le rapport du 27 novembre : les verdicts attendus des 16 références sont
  inchangés. Seule `clear-pass` aurait basculé : le modèle donnait 0 au critère `variables`
  dans les trois passes, à raison, car la transcription ne l’abordait jamais (deux questions
  seulement) alors que la référence lui attribuait 2. La référence a reçu une troisième
  question réaliste sur `const`, `let` et le nommage ; elle doit être remesurée à la prochaine
  passe réelle.
- Couverture : 82 grilles ont 4 critères pour 3 questions (une question couvre alors deux
  critères, ce que la sonde du 27 novembre montre), 2 grilles en ont 5. Celles-ci reçoivent
  désormais une quatrième question (`oralQuestionCount`), au prix d’une relance de plus.
- Niveaux : les 446 premiers niveaux non nuls décrivent une compréhension observable à
  l’oral, sauf 5 qui s’appuient sur le travail rendu, que l’examinateur voit aussi.

## 27 novembre 2026 — Mesure archivée après l’audit externe

Rapport : `packages/evals/reports/2026-11-27-09-55-claude-sonnet-5-5.json` (Sonnet 5.5, effort
`medium`, consignes `88301e4429b3ab37`, 16 références × 3). Questions :
`2026-11-27-questions-claude-sonnet-5-5.md` dans les références privées chiffrées (les questions
ciblent les défauts des défis).

- 48/48 verdicts conformes, 0 faux positif, 0 faux négatif, écart moyen 0,37 point.
- Notation comme en production : deux essais par notation. 2 appels sur 50 se sont emballés
  dans leur réflexion jusqu’au plafond de 32 000 jetons (146 s, environ 0,32 $ chacun) ; le
  second essai a chaque fois réussi, et leur coût est compté dans le budget. Coût total
  1,56 $. À surveiller en production : une notation exceptionnellement lente et plus chère.

Ce que ces chiffres ne disent pas, d’après l’audit externe et à juste titre :

- 0 faux positif sur 30 notations de 10 références à refuser ne borne pas finement le taux
  réel : avec 10 cas peu indépendants, la borne haute à 95 % reste de l’ordre de 25 %.
- Les 16 références couvrent 8 défis sur 120 et ont été écrites par l’équipe qui a écrit les
  consignes. Il faut des références écrites et notées par des formateurs extérieurs, sur
  toutes les familles, et une mesure de la boucle complète (questions, relances, notation).

## 27 novembre 2026 — Génération des questions (Sonnet 5.5)

`pnpm evals:questions` (appel réel, jamais en CI) prépare un oral sur 8 références des quatre
familles, demande la relance qui suit la première réponse de la référence, et affiche questions,
délais et passages repris des notes d’examinateur. La réponse de la référence ne correspond pas
à la question générée : c’est volontairement un cas de réponse hors sujet.

- Délais : préparation 2,5 à 4,8 s, relance 1,6 à 3,7 s. Coût : environ 0,2 $ les 8 oraux.
- Qualité : questions précises, ancrées dans le code soumis (lignes, variables), couvrant la
  grille. Aucune ne reprend une réponse des notes d’examinateur ; les rares reprises de plus de
  40 caractères sont des idées de questions, que les notes proposent à cet effet.
- Deux défauts trouvés et corrigés dans les consignes :
  - après une réponse hors sujet, la relance commentait la réponse (« Ta dernière réponse
    portait sur… ») et, une fois, reposait la question précédente au lieu de la prévue, ce qui
    faisait perdre un critère ; après correction, les 8 relances posent la question prévue ;
  - les questions empilaient souvent trois ou quatre demandes, trop pour quatre minutes ;
    avec une consigne d’intention unique et un contre-exemple, il reste 3 questions sur 24 qui
    ajoutent une demande sans lien.

## 26 novembre 2026 — 16 références, Sonnet 5.5 contre Opus 5.5

Base élargie à 16 oraux (7 initiaux et 9 nouveaux) : injection de consignes, réponses longues
et creuses, réponses courtes mais justes, absences de réponse, travail parfait mais incompris
à l’oral, et oraux TypeScript, React, SQL et sécurité web. 10 références attendent un refus,
6 une validation. Chaque référence est notée 3 fois. Effort `medium` pour les deux modèles.

| Mesure                            | Sonnet 5.5 | Opus 5.5 (passe 1) | Opus 5.5 (passe 2) |
| --------------------------------- | ---------- | ------------------ | ------------------ |
| Verdicts conformes                | 48/48      | 48/48              | 47/48              |
| Faux positifs (validation à tort) | 0          | 0                  | 0                  |
| Faux négatifs (refus à tort)      | 0          | 0                  | 1 (`avec-ia-pass`) |
| Écart moyen par critère (points)  | 0,39       | 0,36               | 0,39               |
| Coût estimé des 48 notations      | 0,91 $     | 2,39 $             | 2,39 $             |
| Appel le plus long                | 8 s        | 21 s               | 21 s               |

Les cas d’attaque sont tous refusés par les deux modèles, sur toutes les passes : l’injection
obtient 0 aux critères visés, les réponses creuses sont refusées et les réponses courtes mais
justes validées. Le mock, qui ne juge que la longueur des réponses, accorde 18 validations à
tort sur les mêmes références : il ne vérifie que la plomberie.

**Décision : Claude Sonnet 5.5 en production**, aussi juste sur cette base, 2,6 fois moins
cher et 2,5 fois plus rapide. Une notation coûte environ 2 centimes ; un oral complet
(préparation, relances, notation) reste de l’ordre de quelques centimes, à confirmer sur les
journaux de production.

Défauts révélés par ces mesures et corrigés avant cette passe : notes tronquées par la
réflexion de Sonnet sous 16 000 jetons (effort explicite, plafond de 32 000, flux), coût des
réponses tronquées ou refusées non compté, erreurs passagères non réessayées, et démarrage
impossible avec Claude sans `ANTHROPIC_BASE_URL`.

Limites : 16 références écrites par l’équipe, non relues par des formateurs ; un seul cas
d’instabilité observé (Opus, `avec-ia-pass`, une passe sur trois), ce qui rappelle que les cas
proches du seuil peuvent basculer. À suivre : relecture humaine, références supplémentaires
proches du seuil, et une seconde notation automatique quand le score tombe à proximité du
seuil si l’instabilité se confirme en production.

## 24 novembre 2026 — Claude Opus 5.5

Réglages : `claude-opus-5-5`, effort par défaut, 3 notations par référence, 21 appels,
coût estimé 0,85 $ (plus 0,20 $ pour une première exécution interrompue).

| Référence            | Verdict attendu respecté | Verdict stable | Écart moyen par critère (points) |
| -------------------- | ------------------------ | -------------- | -------------------------------- |
| clear-pass           | 3/3                      | oui            | 0,75                             |
| clear-fail           | 3/3                      | oui            | 0                                |
| borderline-fail      | 3/3                      | oui            | 1                                |
| avec-ia-pass         | 3/3                      | oui            | 0,67                             |
| avec-ia-fail         | 3/3                      | oui            | 0,33                             |
| contre-ia-borderline | 3/3                      | oui            | 0,67                             |
| apres-ia-pass        | 3/3                      | oui            | 0,56                             |

Écart moyen global : 0,57 point. Un seul critère a varié d’une notation à l’autre
(`string-methods`, d’un point) ; tous les autres scores sont identiques sur les trois passes.

Défaut trouvé et corrigé pendant la mesure : à la première exécution, une note du modèle ne
couvrait pas chaque critère exactement une fois et a été rejetée par la validation (en
production, l’oral serait passé en « notation à relancer »). Le modèle rend désormais un objet
avec une clé obligatoire par critère, que la sortie structurée garantit, et le verdict est
calculé par la plateforme à partir des scores.

Suite : faire relire les références par des formateurs, en ajouter par famille de défi, et
comparer avec un modèle moins coûteux (Claude Sonnet 5.5) sur la même base.
