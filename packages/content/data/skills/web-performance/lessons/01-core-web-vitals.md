---
title: Les Core Web Vitals
summary: Comprendre ce que mesurent LCP, INP et CLS, leurs seuils, et ce qui les dégrade dans une vraie page.
durationMinutes: 55
sources:
  - title: MDN — Largest Contentful Paint (LCP)
    url: https://developer.mozilla.org/fr/docs/Glossary/Largest_contentful_paint
  - title: MDN — Interaction to Next Paint (INP)
    url: https://developer.mozilla.org/fr/docs/Glossary/Interaction_to_next_paint
  - title: MDN — Cumulative Layout Shift (CLS)
    url: https://developer.mozilla.org/fr/docs/Glossary/CLS
  - title: W3C — Largest Contentful Paint
    url: https://www.w3.org/TR/largest-contentful-paint/
---

« Le site est lent » : tout le monde l’a déjà dit, mais personne ne veut dire la même
chose. Un visiteur peut fixer un écran blanc pendant quatre secondes ; un autre voit la
page tout de suite, mais le bouton « Ajouter au panier » ne réagit qu’une demi-seconde
après son clic ; un troisième clique sur un lien… au moment où une bannière pousse le
texte vers le bas, et il ouvre la mauvaise page.

Ce sont trois problèmes différents, avec trois causes différentes. Pour les distinguer,
il faut des **mesures** qui décrivent ce que vit l’utilisateur, et non ce qu’imagine le
développeur sur son ordinateur récent avec la fibre. Cette leçon présente les trois
indicateurs que Google a regroupés sous le nom de **Core Web Vitals** (« signaux web
essentiels ») : **LCP** pour le chargement, **INP** pour la réactivité et **CLS** pour la
stabilité visuelle. Les leçons suivantes montrent comment les mesurer puis les améliorer.

## Ce qui se passe entre le clic et l’affichage

Avant de mesurer, il faut savoir ce que fait le navigateur. Tu connais le début grâce à la
compétence HTTP : une requête part, une réponse revient. Ensuite :

1. **Le document arrive.** Le temps entre le début de la navigation et le premier octet de
   la réponse s’appelle le **TTFB** (*Time To First Byte*). Il comprend la résolution DNS,
   la connexion, TLS, d’éventuelles redirections et le temps de calcul du serveur.
2. **Le navigateur analyse le HTML** (on dit qu’il le *parse*) et construit le DOM. Il
   découvre au passage les ressources : feuilles de style, scripts, images, polices.
3. **Certaines ressources bloquent.** Le navigateur n’affiche rien tant que les feuilles de
   style de `<head>` ne sont pas chargées, et un script classique interrompt l’analyse du
   HTML le temps d’être téléchargé et exécuté (leçon 4).
4. **Le rendu.** Le navigateur calcule les styles, puis la **mise en page** (*layout* :
   position et taille de chaque boîte), puis **peint** les pixels. Le premier affichage
   d’un contenu (texte ou image) est le **FCP** (*First Contentful Paint*).
5. **La page vit.** Les images finissent d’arriver, les polices remplacent les polices de
   secours, le JavaScript ajoute du contenu, l’utilisateur clique et tape.

Tout le code JavaScript de la page, les calculs de style et de mise en page et la peinture
se partagent un seul **fil principal** (*main thread*). Tu as vu dans la compétence sur
l’asynchrone qu’une tâche s’exécute jusqu’au bout et que l’affichage n’est mis à jour
qu’entre deux tâches : c’est la clé de l’indicateur INP.

## LCP : quand le contenu principal est-il affiché ?

### Définition

Le **Largest Contentful Paint** est le moment où le **plus grand élément de contenu
visible dans la fenêtre** est affiché, compté depuis le début de la navigation. L’idée :
quand le plus gros bloc est là, l’utilisateur a l’impression que la page est chargée.

Les éléments candidats sont :

- les images `<img>` (pour une image animée, la première image) ;
- les éléments `<image>` à l’intérieur d’un SVG ;
- les vidéos `<video>`, par leur affiche (*poster*) ou leur première image ;
- les éléments qui ont une image de fond chargée avec `url()` (pas les dégradés) ;
- les blocs de texte, comme un `<p>` ou un `<h1>`.

Pendant le chargement, le plus grand élément change : d’abord le titre, puis l’image
principale quand elle arrive. Le navigateur émet une nouvelle mesure à chaque fois et
**s’arrête dès que l’utilisateur interagit** (clic, touche, défilement) : la dernière
mesure émise est le LCP de la page. Seule compte la partie **visible** de l’élément : une
immense image dont seul un coin dépasse dans la fenêtre compte pour ce coin.

### Seuils

| LCP                    | Appréciation |
| ---------------------- | ------------ |
| 2,5 secondes ou moins  | bon          |
| de 2,5 à 4 secondes    | à améliorer  |
| plus de 4 secondes     | mauvais      |

### Ce qui dégrade le LCP

Prenons le cas le plus fréquent : l’élément LCP est une grande image en haut de page. Son
temps d’affichage se décompose en quatre parties, et chacune a ses coupables.

| Partie                         | Question                                               | Causes typiques                                                            |
| ------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------- |
| Temps jusqu’au premier octet   | Le serveur répond-il vite ?                            | Serveur lent, requêtes SQL coûteuses, redirections, serveur très éloigné   |
| Délai avant le chargement      | L’image est-elle demandée tôt ?                        | Image découverte tard : `loading="lazy"`, fond CSS, insertion par JavaScript |
| Durée du chargement            | L’image est-elle légère ?                              | Fichier trop lourd, trop grand, mauvais format, pas de cache               |
| Délai avant l’affichage        | Une fois reçue, l’image est-elle peinte tout de suite ? | CSS ou script qui bloque le rendu, fil principal occupé                    |

Retiens surtout la deuxième ligne : **une image que le navigateur ne voit pas dans le HTML
ne peut pas être demandée tôt**. Une image de fond déclarée dans un fichier CSS n’est
découverte qu’après le téléchargement et l’analyse de ce fichier ; une image insérée par
un composant JavaScript, qu’après l’exécution du script ; une image en `loading="lazy"` est
ignorée par le préchargement anticipé du navigateur et n’est demandée qu’une fois
l’élément créé et sa position connue. La leçon 3 montre comment corriger chaque cas.

Si l’élément LCP est un bloc de texte, le problème vient plutôt du rendu bloqué (CSS,
scripts) ou de la **police** : si le navigateur attend une police web pour dessiner le
texte, le LCP attend avec lui.

## INP : la page réagit-elle quand on l’utilise ?

### Définition

L’**Interaction to Next Paint** mesure le délai entre une interaction de l’utilisateur et
l’**affichage suivant** : le moment où l’utilisateur voit que quelque chose s’est passé.

Comptent comme interactions : les clics de souris, les appuis sur un écran tactile et les
frappes au clavier (physique ou virtuel). Le survol, le défilement et le zoom ne comptent
pas.

Le navigateur observe **toutes** les interactions de la visite et l’INP retient la plus
lente, en écartant quelques valeurs extrêmes sur les pages très interactives (une valeur
écartée pour chaque tranche de 50 interactions). Sur une page où l’on clique dix fois,
l’INP est donc à peu près la pire des dix réponses. Un seul bouton lent suffit à le
dégrader.

### Les trois phases d’une interaction

Imagine un clic sur un bouton « Filtrer ».

1. **Délai d’entrée** : le clic arrive, mais le fil principal est déjà occupé par une autre
   tâche (un script qui s’initialise, un minuteur). Le gestionnaire d’événement attend.
2. **Durée de traitement** : les gestionnaires `pointerdown`, `pointerup`, `click`
   s’exécutent. S’ils trient 10 000 éléments de façon synchrone, cela se voit ici.
3. **Délai de présentation** : le navigateur recalcule les styles, la mise en page, peint
   et affiche l’image suivante. Un DOM énorme ou des modifications massives allongent
   cette phase.

```text
clic                 début des gestionnaires    fin des gestionnaires     image affichée
 |---- délai d’entrée ----|---- traitement ----------|---- présentation ----|
 |<------------------------------- durée de l’interaction ---------------->|
```

### Seuils

| INP                       | Appréciation |
| ------------------------- | ------------ |
| 200 millisecondes ou moins | bon          |
| de 200 à 500 ms           | à améliorer  |
| plus de 500 ms            | mauvais      |

### Ce qui dégrade l’INP

- Des **tâches longues** sur le fil principal (on parle de tâche longue au-delà de 50 ms) :
  elles retardent le début du traitement de toute interaction qui tombe pendant leur
  exécution. C’est très fréquent au chargement, quand de nombreux scripts s’initialisent.
- Des **gestionnaires d’événements lourds** : calcul synchrone, reconstruction complète
  d’une liste, appels à des bibliothèques coûteuses.
- Des **mises à jour d’affichage coûteuses** : des milliers d’éléments à réafficher, ou un
  code qui force le navigateur à recalculer la mise en page en boucle (leçon 6).

Un appel réseau, lui, ne dégrade généralement pas l’INP : pendant que `fetch` attend la
réponse, le fil principal est libre et le navigateur peut afficher un indicateur de
chargement. C’est pour cela qu’un bon réflexe est de **donner un retour visuel tout de
suite**, puis de faire le travail.

:::note[INP a remplacé FID]
Avant INP, les Core Web Vitals utilisaient le *First Input Delay* (FID), qui ne mesurait que
le délai d’entrée de la **première** interaction. INP l’a remplacé en 2024 : il couvre
toutes les interactions et toute leur durée, jusqu’à l’affichage. Tu croiseras encore FID
dans des articles anciens.

:::

## CLS : la page reste-t-elle stable ?

### Définition

Le **Cumulative Layout Shift** mesure les **décalages de mise en page inattendus** : des
éléments déjà visibles qui changent de position sans que l’utilisateur l’ait demandé. Une
image sans dimensions qui repousse le texte en arrivant, une bannière insérée en haut de
page, une police qui change la hauteur des lignes en se chargeant.

Chaque décalage reçoit un **score**, qui ne dépend pas du temps mais de la surface et de la
distance :

```text
score d’un décalage = fraction d’impact × fraction de distance
```

- La **fraction d’impact** : la surface de la fenêtre touchée par les éléments instables,
  en réunissant leur position avant et après, divisée par la surface de la fenêtre.
- La **fraction de distance** : la plus grande distance parcourue par un élément instable,
  divisée par la plus grande dimension de la fenêtre (largeur ou hauteur).

### Calculer un score à la main

Une fenêtre de 400 × 800 pixels affiche un paragraphe de 300 pixels de haut, de y = 100 à
y = 400. Une image de 200 pixels de haut arrive au-dessus et le pousse de 200 pixels : il
occupe maintenant y = 300 à y = 600.

```js
// Score d’un décalage de mise en page : fraction d’impact × fraction de distance
function layoutShiftScore(viewport, before, after) {
  // Zone touchée : réunion des positions avant et après (même largeur ici)
  const top = Math.min(before.y, after.y);
  const bottom = Math.max(before.y + before.height, after.y + after.height);
  const impactArea = (bottom - top) * before.width;
  const impactFraction = impactArea / (viewport.width * viewport.height);

  // Distance parcourue, rapportée à la plus grande dimension de la fenêtre
  const distance = Math.abs(after.y - before.y);
  const distanceFraction = distance / Math.max(viewport.width, viewport.height);

  return { impactFraction, distanceFraction, score: impactFraction * distanceFraction };
}

const viewport = { width: 400, height: 800 };
const paragraphBefore = { y: 100, width: 400, height: 300 };
const paragraphAfter = { y: 300, width: 400, height: 300 };

const result = layoutShiftScore(viewport, paragraphBefore, paragraphAfter);
console.log(`fraction d’impact : ${result.impactFraction}`);
console.log(`fraction de distance : ${result.distanceFraction}`);
console.log(`score du décalage : ${result.score.toFixed(3)}`);
```

Sortie :

```text
fraction d’impact : 0.625
fraction de distance : 0.25
score du décalage : 0.156
```

La zone touchée va de y = 100 à y = 600, soit 500 × 400 pixels sur les 800 × 400 de la
fenêtre (0,625). Le paragraphe a bougé de 200 pixels sur 800 (0,25). Un seul décalage de
ce genre suffit à dépasser le seuil de 0,1. Note que l’image elle-même n’est pas
« instable » : elle apparaît, elle ne se déplace pas. Ce sont les éléments **déjà
affichés** qui bougent qui comptent.

### Fenêtres de session et seuils

Les décalages sont regroupés en **fenêtres de session** : une rafale de décalages espacés
de moins d’une seconde, sur cinq secondes au plus. Le CLS de la page est le total de la
**pire** fenêtre de session de toute la visite. Une page qui reste ouverte longtemps n’est
donc pas pénalisée par l’accumulation de petits décalages très espacés.

| CLS            | Appréciation |
| -------------- | ------------ |
| 0,1 ou moins   | bon          |
| de 0,1 à 0,25  | à améliorer  |
| plus de 0,25   | mauvais      |

### Ce qui ne compte pas

- Les décalages qui surviennent dans les **500 ms qui suivent une interaction** discrète
  (clic, touche) : ouvrir un menu en cliquant déplace du contenu, mais c’est attendu.
- Les **animations avec `transform`** : déplacer un élément avec `transform: translate()`
  ou l’agrandir avec `transform: scale()` ne change pas la mise en page. Animer `top`,
  `margin` ou `height`, si.

### Ce qui dégrade le CLS

- Images, vidéos et `<iframe>` **sans dimensions** : le navigateur ne réserve pas leur
  place (tu l’as vu dans la compétence sur la mise en page adaptative).
- Contenu **inséré au-dessus** du contenu existant : bannière de cookies ou d’annonce,
  publicité, message chargé après coup.
- **Polices web** dont les dimensions diffèrent de la police de secours : quand elles
  arrivent, les lignes changent de longueur et de hauteur.
- Animations de propriétés qui touchent la mise en page.

## Le 75e centile : mesurer pour tous les visiteurs

Les seuils ne s’appliquent pas à **une** visite, mais à l’ensemble des visites réelles :
une page est jugée « bonne » pour un indicateur si **75 % des visites** au moins sont sous
le seuil. On parle du **75e centile** (ou p75), calculé séparément pour les mobiles et
les ordinateurs.

Ces seuils et la règle du 75e centile ne sont pas une norme du W3C : ce sont des
**conventions** fixées par l’équipe Chrome de Google, qui pilote le programme Web Vitals,
et devenues la référence commune des outils de mesure. Elles peuvent évoluer, comme
l’a montré le remplacement de FID par INP.

Pourquoi pas la moyenne ? Parce qu’elle mélange tout et qu’une poignée de valeurs extrêmes
la déforme. Pourquoi pas la médiane ? Parce qu’elle déclarerait « bonne » une page lente
pour près de la moitié des visiteurs. Le 75e centile oblige à soigner aussi les visiteurs
équipés d’un téléphone modeste ou d’un réseau médiocre.

```js
// LCP mesuré chez 12 visiteurs, en millisecondes
const lcpSamples = [1800, 2100, 950, 4300, 2600, 1700, 2300, 3100, 1500, 2050, 6200, 1900];

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  // Méthode du rang le plus proche : la plus petite valeur
  // telle qu’au moins p % des mesures lui sont inférieures ou égales
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[rank - 1];
}

function rateLcp(ms) {
  if (ms <= 2500) return 'bon';
  if (ms <= 4000) return 'à améliorer';
  return 'mauvais';
}

const average = lcpSamples.reduce((sum, value) => sum + value, 0) / lcpSamples.length;
const p75 = percentile(lcpSamples, 75);

console.log(`moyenne : ${Math.round(average)} ms`);
console.log(`médiane (p50) : ${percentile(lcpSamples, 50)} ms`);
console.log(`75e centile : ${p75} ms -> ${rateLcp(p75)}`);
```

Sortie :

```text
moyenne : 2542 ms
médiane (p50) : 2050 ms
75e centile : 2600 ms -> à améliorer
```

La médiane (2 050 ms) est bonne, mais un visiteur sur quatre attend plus de 2,6 secondes :
la page est « à améliorer ». Il existe plusieurs méthodes de calcul des centiles, qui
donnent des résultats légèrement différents sur de petits échantillons ; sur des milliers
de visites, la différence est négligeable.

## Laboratoire et terrain

Il existe deux grandes façons d’obtenir ces chiffres, et tu dois toujours savoir laquelle
tu regardes.

- Les **données de laboratoire** (*lab data*) : tu charges la page dans un environnement
  contrôlé (ton navigateur avec ses outils, Lighthouse) avec un réseau et un processeur
  simulés. Les mesures sont reproductibles et détaillées, idéales pour diagnostiquer et
  comparer avant/après. Mais ce n’est **qu’une** visite, sur **un** appareil, sans vrai
  utilisateur.
- Les **données de terrain** (*field data*, ou RUM pour *Real User Monitoring*) : la page
  mesure les visites réelles et envoie les valeurs à un serveur. Elles reflètent la
  diversité des appareils, réseaux et comportements, et ce sont elles qu’on compare aux
  seuils. Mais elles arrivent après coup et expliquent mal les causes.

Conséquence importante pour l’INP : il **exige un vrai utilisateur** qui interagit. Un
outil de laboratoire qui charge la page sans cliquer ne peut pas le mesurer ; Lighthouse
utilise à la place le **TBT** (*Total Blocking Time*), la somme des parties des tâches
longues qui dépassent 50 ms pendant le chargement, à partir du premier affichage (FCP). Un TBT élevé annonce un risque d’INP
élevé, mais ce n’est pas la même mesure.

## Pièges et idées reçues

**« Ma page se charge en 1 seconde chez moi. »** Ton ordinateur et ton réseau ne sont pas
ceux de tes visiteurs. Les seuils s’appliquent au 75e centile des visites réelles, et un
téléphone d’entrée de gamme exécute le JavaScript plusieurs fois plus lentement qu’un
ordinateur récent.

**« L’événement `load` mesure le chargement. »** `load` attend toutes les ressources, y
compris des images invisibles en bas de page ; il peut arriver bien après que la page est
utilisable, ou au contraire avant qu’un contenu ajouté par JavaScript s’affiche. LCP
décrit mieux ce que voit l’utilisateur.

**« CLS se mesure en secondes. »** Non : c’est un score sans unité, produit de deux
fractions. Une page peut avoir un CLS de 0,3 en ne bougeant qu’une seule fois.

**« Un bon score au chargement suffit pour l’INP. »** L’INP couvre toute la visite : un
filtre qui fige la page trois minutes après l’arrivée compte autant qu’un problème au
chargement.

**« Une animation fait toujours monter le CLS. »** Pas si elle utilise `transform` ou
`opacity`. C’est l’animation de propriétés de mise en page (`top`, `width`, `margin`) qui
compte.

## Exercices

### Exercice 1 : quel indicateur ?

Pour chaque symptôme, indique l’indicateur principalement touché (LCP, INP ou CLS) et une
cause probable.

1. Sur mobile, la photo principale d’une fiche produit apparaît après cinq secondes.
2. Quand on tape dans le champ de recherche, chaque lettre apparaît avec un temps de retard.
3. Au moment où tu vas cliquer sur « Lire la suite », un bandeau de consentement aux
   cookies apparaît en haut et le bouton descend.
4. Le texte s’affiche vite, mais il « saute » une demi-seconde plus tard en changeant de
   police.
5. La page est blanche pendant trois secondes, puis tout apparaît d’un coup.

:::solution
1. **LCP** : l’image principale est probablement l’élément LCP. Causes possibles : fichier
   trop lourd ou trop grand pour l’écran, image découverte tard (`loading="lazy"`, image de
   fond CSS, insertion par JavaScript), serveur lent.
2. **INP** : chaque frappe est une interaction ; un gestionnaire `input` qui recalcule et
   réaffiche toute la liste de résultats de façon synchrone retarde l’affichage suivant.
3. **CLS** : contenu inséré au-dessus du contenu existant sans place réservée.
4. **CLS** : la police web n’a pas les mêmes dimensions que la police de secours ; les
   lignes changent de longueur et repoussent ce qui suit. (Le LCP n’est pas touché ici :
   le texte était déjà affiché.)
5. **LCP** (et FCP) : quelque chose bloque le rendu, par exemple une feuille de style ou un
   script classique lent dans `<head>`, ou un serveur qui met longtemps à répondre.

:::

### Exercice 2 : calculer un décalage

Dans une fenêtre de 360 × 640 pixels, une bannière de 80 pixels de haut est insérée tout
en haut de la page. Elle repousse de 80 pixels un bloc de contenu de 360 × 400 pixels qui
occupait y = 60 à y = 460. Calcule la fraction d’impact, la fraction de distance et le
score. Ce seul décalage suffit-il à rendre le CLS « mauvais » ?

:::solution
Après le décalage, le bloc occupe y = 140 à y = 540. La zone touchée va de y = 60 à
y = 540 : 480 × 360 pixels.

- Fraction d’impact : (480 × 360) / (360 × 640) = 480 / 640 = **0,75**.
- Fraction de distance : 80 / 640 (la hauteur est la plus grande dimension) = **0,125**.
- Score : 0,75 × 0,125 = **0,09375**, soit environ 0,094.

Ce décalage seul reste sous 0,1 (« bon ») et loin de 0,25. Mais s’il est suivi, moins
d’une seconde après, d’un second décalage du même ordre (par exemple une image sans
dimensions), les deux s’additionnent dans la même fenêtre de session et le CLS dépasse
0,18 : « à améliorer ». Tu peux vérifier avec `layoutShiftScore` en passant
`{ width: 360, height: 640 }`, `{ y: 60, width: 360, height: 400 }` et
`{ y: 140, width: 360, height: 400 }`.

:::

### Exercice 3 : juger avec le bon centile

Voici l’INP mesuré sur huit visites d’une page de recherche, en millisecondes :
`[120, 90, 640, 180, 150, 210, 110, 380]`. Calcule la médiane et le 75e centile avec la
fonction `percentile` de la leçon, puis donne l’appréciation de la page. Que proposes-tu
de regarder en premier ?

:::solution
```js
const inpSamples = [120, 90, 640, 180, 150, 210, 110, 380];

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[rank - 1];
}

console.log(`médiane : ${percentile(inpSamples, 50)} ms`);
console.log(`75e centile : ${percentile(inpSamples, 75)} ms`);
```

Sortie :

```text
médiane : 150 ms
75e centile : 210 ms
```

Valeurs triées : 90, 110, 120, 150, 180, 210, 380, 640. Le rang du 75e centile est
⌈0,75 × 8⌉ = 6, d’où 210 ms : la page est **à améliorer** (au-dessus de 200 ms), même si la
médiane est bonne. Deux visites dépassent largement le seuil (380 et 640 ms) : il faut
chercher quelle interaction est lente et dans quelles conditions (appareil, nombre de
résultats). Les outils de la leçon suivante permettent de reproduire le cas en
laboratoire, avec un processeur ralenti.

:::

## Récapitulatif

- **LCP** : affichage du plus grand élément visible (image, vidéo, fond `url()`, bloc de
  texte). Bon jusqu’à 2,5 s, mauvais au-delà de 4 s. Dégradé par un serveur lent, une
  ressource découverte tard, trop lourde, ou un rendu bloqué.
- **INP** : délai entre une interaction (clic, appui, touche) et l’affichage suivant, pire
  valeur de la visite. Bon jusqu’à 200 ms, mauvais au-delà de 500 ms. Trois phases : délai
  d’entrée, traitement, présentation. Dégradé par les tâches longues et les gestionnaires
  lourds.
- **CLS** : somme des scores (impact × distance) de la pire fenêtre de session. Bon jusqu’à
  0,1, mauvais au-delà de 0,25. Dégradé par les médias sans dimensions, le contenu inséré,
  les polices, les animations de mise en page.
- Les seuils s’appliquent au **75e centile** des visites réelles, séparément pour mobile et
  ordinateur.
- **Laboratoire** pour diagnostiquer et comparer, **terrain** pour juger. L’INP n’existe
  que sur le terrain ; en laboratoire, le TBT en donne un indice.
