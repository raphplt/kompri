---
title: Charger le CSS et le JavaScript sans bloquer
summary: Comprendre les ressources bloquantes, choisir entre defer, async et module, et ne charger le code qu’au moment où il sert.
durationMinutes: 60
sources:
  - title: MDN — L’élément script
    url: https://developer.mozilla.org/fr/docs/Web/HTML/Reference/Elements/script
  - title: MDN — Critical rendering path
    url: https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/Critical_rendering_path
  - title: MDN — import()
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Operators/import
---

Une page peut être blanche pendant deux secondes alors que son HTML est arrivé en
quelques millisecondes. La cause est presque toujours la même : le navigateur **attend**
une feuille de style ou un script avant de pouvoir afficher quoi que ce soit. Ces
ressources sont dites **bloquantes**.

Cette leçon montre, mesures à l’appui, ce qui bloque et pourquoi, puis comment charger le
CSS et le JavaScript de façon à afficher vite **et** à garder le fil principal disponible.

## Un serveur pour simuler des fichiers lents

Pour observer les blocages, il faut des fichiers qui arrivent lentement. Ce petit serveur
Express sert `public/` normalement, et sert aussi n’importe quel fichier de `public/` avec
un retard choisi dans l’URL : `/lent/2000/style.css` répond au bout de 2 secondes.

```js
// server.js — sert public/ et simule des fichiers lents : /lent/<ms>/<fichier>
import path from 'node:path';
import express from 'express';

const app = express();
const publicDir = path.join(import.meta.dirname, 'public');

app.get('/lent/:ms/:file', (req, res) => {
  const delay = Math.min(Number(req.params.ms) || 0, 10_000);
  setTimeout(() => {
    res.sendFile(req.params.file, { root: publicDir });
  }, delay);
});

app.use(express.static(publicDir));

app.listen(3200, () => console.log('http://localhost:3200'));
```

L’option `root` de `sendFile` garantit que le fichier est cherché dans `public/` et refuse
les chemins qui tenteraient d’en sortir. Chaque page de test a la même forme ; seule la
ligne de `<head>` change :

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>classic</title>
  <script src="/lent/2000/first.js"></script>
</head>
<body>
  <h1>Bonjour</h1>
  <script>
    console.log('script en ligne en fin de body');
    document.addEventListener('DOMContentLoaded', () => console.log('DOMContentLoaded'));
  </script>
</body>
</html>
```

`first.js` contient seulement `console.log('first.js exécuté');`, `second.js` affiche
`second.js exécuté`, `style.css` et `print.css` contiennent une règle quelconque.

## Ce qui bloque l’affichage

Mesures relevées dans Chromium (FCP et `DOMContentLoaded` en millisecondes depuis le début
de la navigation, ordre des messages de la console). Seule la ligne de `<head>` change :

| Ligne dans `<head>`                                               | FCP     | DOMContentLoaded |
| ----------------------------------------------------------------- | ------- | ---------------- |
| `<script src="/lent/2000/first.js">`                              | 2040    | 2034             |
| `<script src="/lent/2000/first.js" defer>`                        | 36      | 2018             |
| `<link rel="stylesheet" href="/lent/2000/style.css">`             | 2028    | 2024             |
| `<link rel="stylesheet" href="/lent/2000/print.css" media="print">` | 28    | 12               |

### Une feuille de style bloque le rendu

Le navigateur refuse d’afficher la page tant que les feuilles de style de `<head>` ne sont
pas arrivées : sans elles, il afficherait une page sans mise en forme, puis tout
bougerait (on parle de *FOUC*, *Flash Of Unstyled Content*). C’est pour cela que le FCP
attend 2 secondes dans la troisième ligne. Une feuille de style est donc **bloquante pour
le rendu** : c’est voulu, mais chaque octet de CSS retarde le premier affichage.

Elle bloque aussi les **scripts** qui la suivent : un script peut lire des styles calculés
(`getComputedStyle`), il doit donc attendre que le CSS précédent soit appliqué. Dans la
troisième ligne, le script en ligne de fin de `<body>` attend la feuille de style, ce qui
retarde aussi `DOMContentLoaded`.

Exception : une feuille de style dont l’attribut `media` ne correspond pas à l’écran
(`media="print"`, ou `media="(min-width: 80rem)"` sur un téléphone) est téléchargée en
priorité basse et **ne bloque pas** le rendu (quatrième ligne).

### Un script classique bloque l’analyse du HTML

Quand l’analyseur rencontre `<script src="…">` sans attribut, il **s’arrête** :
téléchargement, exécution, puis seulement la suite du HTML. Le script pourrait en effet
modifier le document avec `document.write`. Tout ce qui suit le script, y compris le
`<h1>`, n’existe pas encore pour le navigateur, d’où un FCP à 2 secondes. Ordre des
messages de la première ligne :

```text
first.js exécuté / script en ligne en fin de body / DOMContentLoaded
```

## `defer`, `async` et `type="module"`

Trois attributs changent ce comportement. Voici l’ordre observé quand `first.js` met
500 ms à arriver et `second.js` arrive immédiatement :

| `<head>` | Ordre des messages |
| -------- | ------------------ |
| `first.js` et `second.js`, tous deux `defer` | script en ligne / first.js / second.js / DOMContentLoaded |
| `first.js` et `second.js`, tous deux `async` | script en ligne / DOMContentLoaded / second.js / first.js |
| `first.js` en `type="module"`, `second.js` classique | second.js / script en ligne / first.js / DOMContentLoaded |

| Attribut          | Téléchargement           | Exécution                                           | Ordre garanti |
| ----------------- | ------------------------ | --------------------------------------------------- | ------------- |
| aucun             | bloque l’analyse         | immédiate                                           | oui           |
| `defer`           | en parallèle             | après l’analyse du HTML, avant `DOMContentLoaded`   | oui           |
| `async`           | en parallèle             | dès que le fichier est arrivé (interrompt l’analyse) | **non**       |
| `type="module"`   | en parallèle             | comme `defer`                                       | oui           |
| `type="module" async` | en parallèle         | dès que le module et ses imports sont prêts         | non           |

- **`defer`** est le bon choix par défaut pour les scripts de l’application : ils ne
  bloquent pas l’analyse, s’exécutent quand le DOM est complet, **dans l’ordre** où ils
  sont écrits. Place-les dans `<head>` : le navigateur les découvre et les télécharge tôt.
- **`async`** convient aux scripts **indépendants**, qui n’ont besoin ni du DOM complet ni
  d’un autre script : statistiques de visite, par exemple. Ne mets jamais `async` sur un
  script qui dépend d’un autre : selon l’ordre d’arrivée des réponses, il s’exécutera
  avant ou après, et le bug n’apparaîtra qu’une fois sur deux.
- **`type="module"`** se comporte comme `defer`, sans avoir besoin de l’attribut. C’est le
  cas des fichiers produits par Vite.
- `defer` et `async` n’ont d’effet que sur les scripts **externes** (avec `src`) ; un
  script classique en ligne s’exécute toujours immédiatement.

:::warning[defer ne fait pas disparaître le travail]
`defer` déplace l’exécution, il ne la raccourcit pas. Expérience : la version corrigée du
laboratoire (`final.html`), à laquelle on ajoute
`<script src="/js/heavy-widget.js" defer></script>` (400 ms de calcul). Résultat de
Lighthouse, identique sur trois exécutions : FCP 0,8 s, LCP 1,1 s, mais **TBT 1 550 ms**
et un score qui tombe de 100 à 74. La tâche ne bloque plus l’affichage, mais elle occupe
le fil principal juste après : un clic à ce moment-là attendra. Pour un tel script, il
faut le charger **plus tard** (à la demande, voir plus bas), le découper (leçon 6) ou
s’en passer.

:::

## Le CSS : petit, et seulement ce qui sert

Puisque tout le CSS de `<head>` bloque le rendu :

- **Réduis-le.** Supprime les règles mortes ; le panneau **Coverage** des outils de Chrome
  (menu ⋮, *More tools*, *Coverage*) montre, pour chaque fichier CSS et JS, la part
  réellement utilisée pendant l’enregistrement. Une feuille utilisée à 10 % sur la page
  d’accueil est un signe de découpage à faire.
- **Sépare ce qui ne sert pas à l’écran** : une feuille d’impression avec `media="print"`.
- **Évite `@import`** dans une feuille de style : le fichier importé n’est découvert qu’une
  fois le premier téléchargé et lu, ce qui enchaîne deux allers-retours. Préfère plusieurs
  `<link>`, ou un seul fichier assemblé par l’outil de construction.
- **CSS critique** : certains sites placent directement dans un `<style>` de `<head>` les
  quelques règles nécessaires au haut de la page, et chargent le reste plus tard. C’est
  efficace, mais délicat à maintenir à la main ; on le réserve aux pages où le CSS est
  vraiment le facteur limitant, avec un outil qui l’automatise.
- **Minifie** (l’outil de construction retire espaces et commentaires) et **compresse**
  (leçon suivante).

## Le JavaScript : ne charger que ce qui sert maintenant

Tout le JavaScript chargé au démarrage doit être téléchargé, analysé, compilé et exécuté,
sur le fil principal, souvent avant que l’utilisateur puisse interagir. Sur un téléphone
modeste, analyser et compiler quelques centaines de kilo-octets de JavaScript se compte en
centaines de millisecondes. Le meilleur code est celui qu’on ne charge pas.

### Découper avec `import()`

L’**import dynamique** `import('./module.js')` charge un module **à la demande** et renvoie
une promesse de ses exports. Exemple : une page de récoltes dont les statistiques
(en pratique, une bibliothèque de graphiques volumineuse) ne servent que si l’on clique.

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Récoltes</title>
  <script type="module" src="/js/main.js"></script>
</head>
<body>
  <h1>Récoltes de la saison</h1>
  <button id="show-stats" type="button">Afficher les statistiques</button>
  <p id="stats"></p>
</body>
</html>
```

```js
// main.js — chargé au démarrage : seulement ce qui sert tout de suite
const button = document.querySelector('#show-stats');
const output = document.querySelector('#stats');

button.addEventListener('click', async () => {
  button.disabled = true;
  output.textContent = 'Chargement…';
  try {
    // Le module n’est téléchargé qu’au premier clic, puis réutilisé
    const { renderStats } = await import('./stats.js');
    renderStats(output, [12, 30, 7, 22]);
  } catch (error) {
    output.textContent = 'Impossible de charger les statistiques.';
    console.error(error);
  } finally {
    button.disabled = false;
  }
});
```

```js
// stats.js — en pratique un module lourd (bibliothèque de graphiques…), chargé à la demande
console.log('stats.js évalué');

export function renderStats(container, values) {
  const total = values.reduce((sum, value) => sum + value, 0);
  container.textContent = `${values.length} récoltes, ${total} kg au total`;
}
```

Requêtes et messages observés dans Chromium : au chargement, seulement `/stats.html` et
`/js/main.js`. Au premier clic :

```text
requête : /js/stats.js
console : stats.js évalué
texte : 4 récoltes, 71 kg au total
```

Au second clic, **aucune** nouvelle requête et pas de nouveau message : un module n’est
évalué qu’une fois, `import()` renvoie le même module.

Points à retenir :

- le chemin de `import()` est relatif au **module** qui l’appelle (`main.js`), pas à la
  page ;
- `import()` peut échouer (réseau coupé, fichier supprimé après une mise à jour) : gère
  l’erreur et rends l’interface à nouveau utilisable ;
- affiche un état de chargement : le premier clic attend un téléchargement.

Avec Vite, chaque `import()` produit automatiquement un **fichier séparé** (un *chunk*)
au moment du `vite build`. Le découpage par page ou par fonctionnalité rare (éditeur de
texte riche, graphiques, carte interactive, panneau d’administration) est le levier le plus
efficace pour réduire le JavaScript initial.

### Les scripts tiers

Les scripts d’autres sociétés (statistiques, publicité, discussion en ligne, vidéo
intégrée) sont souvent les plus lourds de la page, et tu ne les contrôles pas.

- Charge-les avec `async` s’ils sont indépendants, ou après le chargement de la page.
- Pour un widget lourd utilisé par une minorité (fenêtre de discussion, carte), affiche
  d’abord une **façade** : une image ou un bouton léger ; le vrai script n’est chargé, avec
  `import()` ou un `<script>` ajouté dynamiquement, qu’au clic.
- Si un domaine tiers est indispensable dès le chargement,
  `<link rel="preconnect" href="https://exemple-tiers.example">` dans `<head>` permet
  d’ouvrir la connexion (DNS, TCP, TLS) en avance.
- Fais l’inventaire régulièrement : chaque script tiers a un coût, mesure-le (onglet
  Bottom-up du panneau Performance, regroupé par domaine) et demande-toi s’il le vaut.

### Le JavaScript qui ne sert à rien

- **Minification** et **élimination du code mort** (*tree shaking* : les exports jamais
  importés ne sont pas inclus) : Vite le fait au `build`, à condition d’importer
  précisément (`import { debounce } from 'lodash-es'` plutôt que toute la bibliothèque).
- Les **polyfills** et la transpilation pour de vieux navigateurs alourdissent le code ;
  cible les navigateurs que tes visiteurs utilisent réellement.
- Le panneau **Coverage** montre aussi le JavaScript non exécuté au chargement : un fort
  pourcentage inutilisé indique un découpage à faire.

## Pièges et idées reçues

- **« Mettre les scripts en bas du body suffit. »** C’était la technique d’avant `defer` :
  elle évite de bloquer l’affichage, mais le navigateur découvre le script tard. `defer`
  dans `<head>` fait mieux : téléchargement immédiat, exécution après l’analyse.
- **`async` sur des scripts dépendants** : l’ordre d’exécution dépend de l’ordre d’arrivée
  des réponses. Le bug est intermittent.
- **Croire que `defer` rend un script gratuit** : son exécution occupe toujours le fil
  principal.
- **`@import` en cascade** dans le CSS : allers-retours en série.
- **Une feuille de style « pour plus tard » sans `media`** : elle bloque le rendu comme les
  autres.
- **`import()` sans gestion d’erreur** : un bouton qui ne fait plus rien après une mise en
  ligne qui a supprimé l’ancien fichier.

## Exercices

### Exercice 1 : prévoir l’ordre

Sans exécuter, donne l’ordre des messages. `a.js` met 300 ms à arriver, `b.js` et `c.js`
arrivent immédiatement. Chaque fichier affiche son nom.

```html
<head>
  <script src="/lent/300/a.js" defer></script>
  <script src="/b.js" async></script>
  <script src="/c.js" defer></script>
</head>
<body>
  <script>console.log('en ligne');</script>
</body>
```

Vérifie ensuite avec le serveur de la leçon.

:::solution
Raisonnement : `en ligne` s’exécute pendant l’analyse du HTML. Les scripts `defer`
s’exécutent une fois l’analyse terminée, **dans l’ordre du document** : `a.js` (même s’il
arrive après `c.js`), puis `c.js`. `b.js`, en `async`, s’exécute dès qu’il est arrivé,
sans ordre garanti par rapport aux autres.

Résultat observé dans Chromium, identique sur cinq chargements :
`en ligne`, `b.js`, `a.js`, `c.js`. Les seules certitudes sont `a.js` avant `c.js`, tous
deux après `en ligne` ; la position de `b.js` dépend du moment où il arrive, c’est le
principe d’`async`.

:::

### Exercice 2 : réparer un `<head>`

Ce `<head>` donne un FCP de 3,1 s en conditions mobiles simulées. `vendor.js` (une
bibliothèque) et `app.js` (qui l’utilise) sont des scripts classiques ; `analytics.js` est
indépendant ; `print.css` ne sert qu’à l’impression ; `chat-widget.js` ouvre une fenêtre de
discussion utilisée par 2 % des visiteurs.

```html
<head>
  <script src="/js/vendor.js"></script>
  <script src="/js/app.js"></script>
  <script src="/js/analytics.js"></script>
  <script src="https://chat.example.com/chat-widget.js"></script>
  <link rel="stylesheet" href="/css/style.css">
  <link rel="stylesheet" href="/css/print.css">
</head>
```

Réécris-le et justifie chaque changement.

:::solution
```html
<head>
  <link rel="stylesheet" href="/css/style.css">
  <link rel="stylesheet" href="/css/print.css" media="print">
  <script src="/js/vendor.js" defer></script>
  <script src="/js/app.js" defer></script>
  <script src="/js/analytics.js" async></script>
</head>
```

- `vendor.js` et `app.js` en `defer` : plus de blocage de l’analyse, et l’ordre est
  conservé (`app.js` trouve la bibliothèque). Surtout pas `async`.
- `analytics.js` en `async` : indépendant, il s’exécute quand il arrive.
- `print.css` avec `media="print"` : il ne bloque plus le rendu à l’écran.
- `chat-widget.js` retiré du `<head>` : on affiche un bouton « Discuter avec nous » léger,
  et le script n’est chargé qu’au clic (façade). Il n’occupe plus le fil principal des
  98 % qui ne s’en servent pas.
- `style.css` reste bloquant, c’est normal ; on peut le réduire (Coverage) s’il est gros.

Mesure ensuite : FCP, TBT, et les priorités dans le panneau Réseau.

:::

### Exercice 3 : charger à la demande

Une page de contact intègre une carte interactive (`map.js`, 400 Kio, qui exporte
`showMap(container)`) chargée au démarrage avec `<script type="module" src="/js/map.js">`.
La carte est sous le formulaire. Écris le code qui ne charge la carte que lorsque
l’utilisateur clique sur « Afficher la carte », avec un message pendant le chargement et
un message d’erreur si le chargement échoue.

:::solution
```html
<button id="show-map" type="button">Afficher la carte</button>
<div id="map" aria-live="polite"></div>
<script type="module" src="/js/contact.js"></script>
```

```js
// contact.js
const button = document.querySelector('#show-map');
const container = document.querySelector('#map');

button.addEventListener('click', async () => {
  button.disabled = true;
  container.textContent = 'Chargement de la carte…';
  try {
    const { showMap } = await import('./map.js');
    container.textContent = '';
    showMap(container);
    button.hidden = true; // la carte est affichée, le bouton ne sert plus
  } catch (error) {
    container.textContent = 'La carte n’a pas pu être chargée. Réessaie plus tard.';
    button.disabled = false;
    console.error(error);
  }
});
```

`map.js` n’est plus téléchargé ni évalué au chargement : le JavaScript initial et le TBT
baissent. `aria-live="polite"` annonce les messages aux lecteurs d’écran. Pour aller plus
loin, la carte pourrait aussi se charger automatiquement quand elle approche de la zone
visible, avec un `IntersectionObserver`.

:::

## Récapitulatif

- Les feuilles de style de `<head>` **bloquent le rendu** et les scripts qui les suivent ;
  une feuille dont le `media` ne correspond pas ne bloque pas.
- Un script classique **bloque l’analyse** du HTML. `defer` : téléchargement en parallèle,
  exécution après l’analyse, dans l’ordre. `async` : exécution dès l’arrivée, sans ordre.
  `type="module"` se comporte comme `defer`.
- `defer` déplace le travail, il ne le supprime pas : un script lourd différé fait monter
  le TBT et menace l’INP.
- CSS : petit, sans `@import` en cascade, impression séparée, minifié.
- JavaScript : ne charger au démarrage que ce qui sert ; `import()` pour le reste (Vite
  crée un fichier par import dynamique) ; façades pour les widgets tiers ; panneau
  Coverage pour repérer le code inutilisé.
