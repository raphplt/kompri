---
title: Libérer le fil principal et stabiliser la mise en page
summary: Découper les tâches longues, rendre la main au navigateur avec scheduler.yield, éviter les mises en page forcées et supprimer les décalages de mise en page.
durationMinutes: 70
sources:
  - title: MDN — Tâche longue
    url: https://developer.mozilla.org/fr/docs/Glossary/Long_task
  - title: MDN — Scheduler.yield()
    url: https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield
  - title: MDN — Cumulative Layout Shift (CLS)
    url: https://developer.mozilla.org/fr/docs/Glossary/CLS
  - title: MDN — aspect-ratio
    url: https://developer.mozilla.org/fr/docs/Web/CSS/Reference/Properties/aspect-ratio
---

Les leçons précédentes ont accéléré le **chargement**. Il reste deux défauts du
laboratoire, qui se voient une fois la page affichée : le bouton « Afficher les
parcelles » fige la page pendant 300 ms (INP), et la page bouge toute seule quand
l’image et la bannière arrivent (CLS).

Ces deux problèmes ont une racine commune : le **fil principal**. C’est lui qui exécute
ton JavaScript, mais aussi le calcul des styles, la mise en page et la peinture. Tant que
ton code l’occupe, le navigateur ne peut ni répondre à un clic ni afficher quoi que ce
soit ; et chaque fois que la mise en page change sans prévenir, l’utilisateur perd ses
repères.

## Les tâches longues

Rappel de la compétence sur l’asynchrone : la boucle d’événements exécute **une tâche
jusqu’au bout**, puis les microtâches, puis met éventuellement à jour l’affichage. Une
**tâche longue** est une tâche qui occupe le fil principal **plus de 50 ms**. Pourquoi 50 ?
Une réponse en moins de 100 ms environ paraît immédiate. Si aucune tâche ne dépasse 50 ms,
un clic qui tombe pendant l’une d’elles attend au plus 50 ms, et il reste à peu près
50 ms pour le traiter et afficher le résultat. Ce seuil est une **convention** proposée
par l’équipe Chrome et reprise par l’API Long Tasks du W3C, pas une limite technique.
Le seuil « bon » de l’INP (200 ms) est plus tolérant, car il compte toute la durée de
l’interaction, affichage compris.

Une tâche longue dégrade l’INP de deux façons :

- **délai d’entrée** : un clic qui arrive pendant la tâche attend qu’elle se termine ;
- **durée de traitement** : si c’est ton gestionnaire d’événement qui travaille longtemps,
  l’affichage suivant attend la fin du gestionnaire. Même le texte « Chargement… » que tu
  écris au début du gestionnaire n’apparaît qu’à la fin : l’affichage n’a lieu
  **qu’entre** deux tâches.

Quatre stratégies, de la plus efficace à la plus technique : **faire moins de travail**,
**le faire moins cher** (sans mises en page forcées), **le découper** en rendant la main,
ou **le déplacer** hors du fil principal.

## Faire moins de travail, et moins cher

### Un champ de recherche trop lent

Une page liste 5 000 parcelles et filtre par culture à chaque frappe. Première version :

```js
// filter-slow.js
import { parcels } from './parcels-data.js'; // 5000 objets { id, name, crop }

const input = document.querySelector('#search');
const list = document.querySelector('#results');
const count = document.querySelector('#count');

input.addEventListener('input', () => {
  const term = input.value.trim().toLowerCase();
  list.innerHTML = '';
  for (const parcel of parcels) {
    if (!parcel.crop.includes(term)) continue;
    const item = document.createElement('li');
    item.textContent = `${parcel.name} : ${parcel.crop}`;
    list.append(item);
    count.textContent = `${list.children.length} résultats (hauteur ${list.offsetHeight} px)`;
  }
});
```

Deuxième version, sans la ligne qui lit `offsetHeight` dans la boucle (le compteur est mis
à jour une seule fois après la boucle). Troisième version :

```js
// filter-fast.js
import { parcels } from './parcels-data.js';

const input = document.querySelector('#search');
const list = document.querySelector('#results');
const count = document.querySelector('#count');

input.addEventListener('input', () => {
  const term = input.value.trim().toLowerCase();
  const matches = parcels.filter((parcel) => parcel.crop.includes(term));
  const fragment = document.createDocumentFragment();
  for (const parcel of matches.slice(0, 100)) {
    const item = document.createElement('li');
    item.textContent = `${parcel.name} : ${parcel.crop}`;
    fragment.append(item);
  }
  list.replaceChildren(fragment); // une seule modification du DOM
  count.textContent = `${matches.length} résultats (100 premiers affichés)`;
});
```

Durée de l’interaction pour la première frappe (« t », 3 000 résultats), mesurée avec
`PerformanceObserver` dans Chromium, sans puis avec un processeur ralenti quatre fois :

| Version                                 | Sans ralentissement | Processeur 4x |
| --------------------------------------- | ------------------- | ------------- |
| 1. lecture de `offsetHeight` dans la boucle | 1 984 ms         | plus de 11 s  |
| 2. sans cette lecture                   | 56 ms               | 296 ms        |
| 3. 100 résultats, un seul ajout au DOM  | 16 ms               | 32 ms         |

Deux leçons ressortent.

**Afficher moins.** Personne ne lit 3 000 lignes. Afficher les 100 premières (avec une
pagination ou un bouton « Afficher plus ») divise le travail de création des éléments, de
mise en page et de peinture. Un DOM énorme ralentit **chaque** mise à jour de la page, pas
seulement celle-ci.

**Ne pas forcer la mise en page.** La version 1 est catastrophique à cause d’une seule
ligne : `list.offsetHeight`.

### Les mises en page forcées

Quand tu modifies le DOM ou un style, le navigateur ne recalcule pas la mise en page tout
de suite : il note que c’est à refaire et attend le prochain affichage. Mais si tu
**lis** ensuite une valeur géométrique (`offsetHeight`, `offsetWidth`,
`getBoundingClientRect()`, `scrollTop`, `getComputedStyle(…).width`…), il doit te donner
une valeur exacte : il **recalcule la mise en page immédiatement**, de façon synchrone.
Alterner écriture et lecture dans une boucle provoque un recalcul complet à chaque tour :
on parle de *layout thrashing*.

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Mises en page forcées</title>
  <style>.bar { height: 10px; background: teal; margin: 2px 0; }</style>
</head>
<body>
  <div id="bars"></div>
  <script>
    const container = document.querySelector('#bars');
    for (let i = 0; i < 1000; i++) {
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.width = '100px';
      container.append(bar);
    }
    const bars = [...document.querySelectorAll('.bar')];

    function interleaved() {
      for (const bar of bars) {
        // lecture (offsetWidth) puis écriture (style.width), 1000 fois
        bar.style.width = `${bar.offsetWidth + 1}px`;
      }
    }

    function batched() {
      const widths = bars.map((bar) => bar.offsetWidth); // toutes les lectures
      bars.forEach((bar, i) => {
        bar.style.width = `${widths[i] + 1}px`; // puis toutes les écritures
      });
    }

    for (const fn of [interleaved, batched]) {
      const start = performance.now();
      fn();
      container.offsetWidth; // force la dernière mise en page pour comparer à égalité
      console.log(`${fn.name} : ${(performance.now() - start).toFixed(1)} ms`);
    }
  </script>
</body>
</html>
```

Console de Chromium sur trois chargements (les valeurs varient d’une machine à l’autre) :

```text
interleaved : 810.4 ms
batched : 4.8 ms
interleaved : 650.0 ms
batched : 3.6 ms
interleaved : 674.9 ms
batched : 4.1 ms
```

Même résultat final, cent fois plus rapide : **toutes les lectures d’abord, toutes les
écritures ensuite**. Le panneau Performance signale ces recalculs forcés : des blocs
violets *Layout* sous ta fonction, marqués d’un triangle rouge, et, dans les versions
récentes, un diagnostic *Forced reflow* dans le volet Insights.

### Animer sans mise en page

Pour animer, préfère `transform` et `opacity`, que le navigateur peut traiter sans refaire
la mise en page (et souvent hors du fil principal). Animer `width`, `height`, `top`,
`left` ou `margin` recalcule la mise en page à chaque image, et ces animations comptent
dans le CLS si elles déplacent d’autres éléments.

## Découper : rendre la main au navigateur

Parfois, le travail est réellement long : analyser un fichier importé, recalculer un
planning, traiter des milliers de lignes. On ne peut pas le supprimer, mais on peut le
**découper en morceaux** et, entre deux morceaux, **rendre la main** au navigateur pour
qu’il affiche et traite les clics en attente.

### `await` ne suffit pas

Erreur classique : penser qu’un `await` rend la main. Un `await` sur une promesse déjà
résolue programme une **microtâche**, et les microtâches passent **toutes** avant la tâche
suivante. Démonstration (dans Node.js, fichier `.mjs` ou projet en `"type": "module"`) :

```js
// Rendre la main : microtâche ou nouvelle tâche ?
function busyWork(ms) {
  const start = performance.now();
  while (performance.now() - start < ms) {
    // simule un morceau de calcul
  }
}

async function processInChunks(label, pause) {
  const start = performance.now();
  const elapsed = () => `${Math.round(performance.now() - start)} ms`;
  // Une autre tâche attend son tour (un clic, par exemple)
  const otherTask = new Promise((resolve) => {
    setTimeout(() => {
      console.log(`[${label}] autre tâche exécutée à ${elapsed()}`);
      resolve();
    }, 0);
  });
  for (let chunk = 0; chunk < 5; chunk++) {
    busyWork(20); // un morceau de 20 ms
    await pause(); // « rendre la main »… vraiment ?
  }
  console.log(`[${label}] travail terminé à ${elapsed()}`);
  await otherTask;
}

await processInChunks('microtâche', () => Promise.resolve());
await processInChunks('setTimeout', () => new Promise((resolve) => setTimeout(resolve, 0)));
```

Sortie obtenue (les millisecondes varient légèrement) :

```text
[microtâche] travail terminé à 101 ms
[microtâche] autre tâche exécutée à 103 ms
[setTimeout] autre tâche exécutée à 20 ms
[setTimeout] travail terminé à 107 ms
```

Avec `Promise.resolve()`, les cinq morceaux forment **une seule tâche** de 100 ms : l’autre
tâche attend la fin. Avec `setTimeout`, chaque pause crée une **nouvelle tâche** : l’autre
tâche passe dès la fin du premier morceau, à 20 ms. Dans un navigateur, c’est là que
l’affichage et les clics peuvent s’intercaler.

### `scheduler.yield()`

`setTimeout(…, 0)` a un défaut : la suite de ton travail repart **en fin de file**,
derrière toutes les tâches déjà programmées (par exemple les minuteurs d’un script tiers).
La méthode `scheduler.yield()`, conçue exactement pour cet usage, rend la main au
navigateur mais donne à la suite une **priorité** sur les autres tâches de même niveau.

```js norun
// À coller dans la console de Chrome ou d’Edge (scheduler.yield requis)
async function demo(label, pause) {
  setTimeout(() => console.log(`${label} : autre tâche, programmée avant la pause`), 0);
  await pause();
  console.log(`${label} : suite du travail`);
  await new Promise((resolve) => setTimeout(resolve, 20)); // laisse finir l’autre tâche
}

await demo('setTimeout', () => new Promise((resolve) => setTimeout(resolve, 0)));
await demo('scheduler.yield', () => scheduler.yield());
```

Sortie dans Chromium :

```text
setTimeout : autre tâche, programmée avant la pause
setTimeout : suite du travail
scheduler.yield : suite du travail
scheduler.yield : autre tâche, programmée avant la pause
```

Dans les deux cas, le navigateur a pu afficher et traiter les entrées pendant la pause ;
mais avec `scheduler.yield()`, ton travail ne se retrouve pas derrière tout le reste.

:::warning[Compatibilité de scheduler.yield]
D’après les tables de compatibilité de MDN, `scheduler.yield()` est disponible dans
Chrome et Edge depuis la version 129 et dans Firefox depuis la version 142, mais **pas**
dans Safari. Il faut donc toujours prévoir une solution de repli.

:::

### Une fonction de découpage réutilisable

```js
// Traiter une longue liste par tranches de 40 ms au plus
function yieldToMain() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function processInBatches(items, handle, budgetMs = 40) {
  let index = 0;
  let batches = 0;
  let longest = 0;
  while (index < items.length) {
    const start = performance.now();
    // Traite des éléments tant que la tranche n’a pas dépassé son budget
    while (index < items.length && performance.now() - start < budgetMs) {
      handle(items[index]);
      index++;
    }
    batches++;
    longest = Math.max(longest, performance.now() - start);
    await yieldToMain(); // le navigateur peut afficher et traiter un clic ici
  }
  return { batches, longest };
}

// 50 000 relevés de récolte à analyser
const harvests = Array.from({ length: 50000 }, (_, i) => ({ kg: (i * 37) % 11 }));
let score = 0;
const { batches, longest } = await processInBatches(harvests, (harvest) => {
  // un traitement coûteux par élément (simulé par une petite boucle de calcul)
  for (let step = 1; step <= 200; step++) {
    score += Math.sqrt(harvest.kg * step) % 1;
  }
});

console.log(`score : ${Math.round(score)}`);
console.log(`${batches} tranches, la plus longue : ${longest.toFixed(1)} ms`);
console.log(`aucune tâche longue : ${longest < 50}`);
```

Sortie obtenue avec Node.js 24 (le nombre de tranches dépend de la vitesse de la machine :
4 dans Chromium sur la même machine) :

```text
score : 4431135
7 tranches, la plus longue : 40.1 ms
aucune tâche longue : true
```

- `globalThis.scheduler?.yield` teste la présence de l’API sans erreur : dans Safari ou
  Node.js, `scheduler` n’existe pas et on se replie sur `setTimeout`.
- Le **budget** de temps (40 ms) adapte la taille des tranches à la machine : un téléphone
  lent fera simplement plus de tranches. C’est plus robuste qu’un nombre fixe d’éléments.
- Le résultat (`score`) est identique à un traitement d’un seul bloc : seul l’ordonnancement
  change.

### Dans un gestionnaire d’événement : afficher d’abord

Dans `final.html`, le bouton du laboratoire commence par écrire « Calcul… », puis rend la
main **avant** de travailler :

```js
document.querySelector('#filter').addEventListener('click', async () => {
  const count = document.querySelector('#count');
  count.textContent = 'Calcul…'; // retour visuel immédiat
  for (let chunk = 0; chunk < 8; chunk++) {
    await yieldToMain(); // rend la main au navigateur entre deux morceaux
    const start = performance.now();
    while (performance.now() - start < 40) {
      // le même calcul, en morceaux de 40 ms
    }
  }
  count.textContent = '2000 parcelles';
});
```

Mesuré dans Chromium, l’interaction passe de 304 ms à 16 ms : l’affichage suivant
(« Calcul… ») a lieu dès la première pause. Le travail total est toujours là, mais la page
répond, et un autre clic pourrait s’intercaler. Si un deuxième clic arrive pendant le
calcul, pense à ignorer ou annuler le premier traitement (un drapeau, ou un
`AbortController` comme dans la compétence sur l’asynchrone).

### Déplacer le travail

Pour un calcul pur (sans DOM) vraiment lourd, un **Web Worker** l’exécute sur un autre
fil : le fil principal reste libre. Le worker ne peut pas toucher au DOM et communique par
messages (`postMessage`). C’est l’outil adapté pour analyser un gros fichier ou compresser
une image dans le navigateur ; pour quelques centaines de millisecondes de travail lié au
DOM, le découpage suffit.

Et pour les frappes au clavier, souviens-toi qu’on peut souvent **faire moins souvent** :
attendre une courte pause dans la frappe avant de lancer une recherche coûteuse
(technique dite de *debounce*), tout en affichant la saisie immédiatement.

## Stabiliser la mise en page

Retour au CLS. Pour chaque cause, une mesure relevée dans Chromium (fenêtre de 412 × 823
pixels) avec l’observateur `layout-shift` de la leçon 2, puis la correction.

### Images, vidéos, iframes : réserver la place

```html
<h1>Jardin partagé</h1>
<img src="/lent/1000/jardin-800.jpg" alt="Le jardin">
<p>Bienvenue au jardin partagé du quartier…</p>
```

L’image arrive au bout d’une seconde et repousse le texte : un décalage de **0,0745**. Avec
`width="800" height="533"` sur l’`<img>` (et la règle
`img { max-width: 100%; height: auto; }`), le navigateur réserve un rectangle aux bonnes proportions dès le départ : **aucun
décalage**. Tu as vu ce mécanisme dans la compétence sur la mise en page adaptative ; c’est
la correction de CLS la plus rentable.

Pour un contenu sans attributs de dimensions (une `<iframe>` de vidéo dont la largeur suit
la colonne, une carte, un lecteur), réserve la place en CSS :

```css
.video-embed {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
}

.map-slot {
  min-height: 20rem; /* hauteur de la carte qui sera chargée plus tard */
}
```

### Contenu inséré : réserver ou insérer ailleurs

```js
setTimeout(() => {
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.textContent = 'Inscriptions ouvertes !';
  document.querySelector('.slot').append(banner);
}, 1000);
```

Avec un `.slot` vide en haut de page, l’arrivée de la bannière provoque un décalage de
**0,0140**. Avec `.slot { min-height: 3.5rem; }`, plus aucun décalage, car la bannière
tient dans l’espace réservé.

Attention à **réserver la vraie hauteur** : dans le laboratoire, une bannière au texte plus
long passait sur deux lignes à 412 pixels de large, et un emplacement de 3,5rem laissait
encore un petit décalage (0,009). `final.css` réserve 5rem. Teste toujours la largeur la
plus étroite.

Autres solutions, selon le cas :

- insérer le contenu **sous** la zone visible, ou en **superposition**
  (`position: fixed` pour un bandeau de cookies en bas d’écran) : il ne pousse rien ;
- afficher un **squelette** (*skeleton*) de la bonne taille pendant le chargement d’une
  liste ;
- n’insérer du contenu qu’en réponse à une action de l’utilisateur : les décalages dans les
  500 ms qui suivent un clic ne comptent pas.

### Les polices

Quand une police web remplace la police de secours (`font-display: swap`), les lignes
changent de largeur et de hauteur. Sur la page de test, le changement de police a produit
un petit décalage de **0,0029** : petit, mais il grandit avec la quantité de texte. Trois
remèdes, combinables :

- précharger la police critique (leçon 3) pour qu’elle arrive avant le premier affichage ;
- `font-display: optional` : la norme interdit à une police `optional` de faire sauter la
  page ; si elle n’est pas prête pour le premier affichage, la police de secours reste ;
- rapprocher les dimensions de la police de secours de celles de la police web, avec les
  descripteurs `size-adjust`, `ascent-override`, `descent-override` et
  `line-gap-override` dans une règle `@font-face` qui pointe vers une police locale :

```css
/* Police de secours ajustée : les pourcentages sont propres à chaque couple de polices */
@font-face {
  font-family: 'Inter fallback';
  src: local('Arial');
  size-adjust: 107%;
  ascent-override: 90%;
}

body {
  font-family: 'Inter', 'Inter fallback', sans-serif;
}
```

Les valeurs se calculent à partir des métriques des deux polices (des outils et certains
frameworks le font automatiquement) : celles ci-dessus ne sont qu’une illustration à
ajuster. `size-adjust` est pris en charge par Chrome, Firefox et Safari ;
`ascent-override` ne l’est pas encore par Safari selon MDN.

## Pièges courants

- **`await Promise.resolve()` pour « rendre la main »** : c’est une microtâche, la tâche
  continue. Il faut `scheduler.yield()` ou un `setTimeout`.
- **`scheduler.yield()` sans repli** : `ReferenceError` dans Safari, où `scheduler` n’existe pas.
- **Lire `offsetHeight` ou `getBoundingClientRect()` dans une boucle qui modifie le DOM** :
  une mise en page complète à chaque tour.
- **Afficher des milliers d’éléments** : chaque mise à jour devient lente.
- **Écrire « Chargement… » puis calculer de façon synchrone** : le message ne s’affiche
  qu’après le calcul.
- **Retirer `width` et `height` des images** « parce que le CSS gère la taille ».
- **Réserver une place trop petite** : le décalage diminue mais ne disparaît pas.
- **Animer `top` ou `height`** au lieu de `transform`.

## Exercices

### Exercice 1 : trouver la tâche longue

Ce gestionnaire trie et affiche 20 000 commandes à chaque clic sur un en-tête de colonne.
L’INP de la page est de 650 ms au 75e centile. Explique ce qui coûte, puis propose une
version qui garde l’interaction sous 200 ms sur un téléphone moyen.

```js
header.addEventListener('click', () => {
  status.textContent = 'Tri en cours…';
  orders.sort((a, b) => a.customer.localeCompare(b.customer));
  table.innerHTML = '';
  for (const order of orders) {
    const row = table.insertRow();
    row.insertCell().textContent = order.customer;
    row.insertCell().textContent = order.total;
    row.style.height = `${row.offsetHeight + 4}px`;
  }
  status.textContent = '';
});
```

:::solution
Ce qui coûte : le tri de 20 000 éléments avec `localeCompare` ; la création de 20 000
lignes et 40 000 cellules dans le DOM vivant ; surtout, la lecture de `row.offsetHeight`
juste après une modification, qui force une mise en page complète à **chaque** ligne. Le
message « Tri en cours… » ne s’affiche jamais : tout se passe dans une seule tâche.

```js
const collator = new Intl.Collator('fr'); // plus rapide que localeCompare répété
const PAGE_SIZE = 100;

header.addEventListener('click', async () => {
  status.textContent = 'Tri en cours…';
  await yieldToMain(); // laisse le navigateur afficher le message
  orders.sort((a, b) => collator.compare(a.customer, b.customer));
  await yieldToMain();
  const fragment = document.createDocumentFragment();
  for (const order of orders.slice(0, PAGE_SIZE)) {
    const row = document.createElement('tr');
    const customer = document.createElement('td');
    customer.textContent = order.customer;
    const total = document.createElement('td');
    total.textContent = order.total;
    row.append(customer, total);
    fragment.append(row);
  }
  table.replaceChildren(fragment);
  status.textContent = '';
});
```

```css
#orders tr {
  height: 2.5rem; /* une hauteur fixe en CSS plutôt que mesurée en JavaScript */
}
```

Changements : retour visuel puis `yieldToMain()` (la fonction de la leçon, avec repli) ;
`Intl.Collator` réutilisé ; 100 lignes affichées (pagination) au lieu de 20 000 ; un seul
ajout au DOM ; la hauteur fixée en CSS, ce qui supprime la mise en page forcée. Vérifie
avec le panneau Performance, processeur ralenti 4x ou 6x : plus de bloc *Layout* répété, et
une interaction sous 200 ms. Si le tri lui-même restait trop long, on le confierait à un
Web Worker.

:::

### Exercice 2 : prévoir l’ordre

Sans exécuter, donne l’ordre des messages. Vérifie ensuite dans Node.js (fichier `.mjs`).

```js
setTimeout(() => console.log('A. minuteur'), 0);

async function work() {
  console.log('B. début');
  await Promise.resolve();
  console.log('C. après microtâche');
  await new Promise((resolve) => setTimeout(resolve, 0));
  console.log('D. après setTimeout');
}

await work();
console.log('E. fin');
```

:::solution
```text
B. début
C. après microtâche
A. minuteur
D. après setTimeout
E. fin
```

`B` est synchrone. `await Promise.resolve()` ne programme qu’une microtâche : `C` passe
avant le minuteur `A`, qui est une tâche. Le second `await` attend un nouveau `setTimeout`,
placé **derrière** `A` dans la file des tâches : `A`, puis `D`. `E` attend la fin de
`work()`. C’est toute la différence entre « attendre » et « rendre la main au
navigateur ».

:::

### Exercice 3 : corriger les décalages

Cette page d’article a un CLS de 0,31 au 75e centile. Trouve les causes et corrige le HTML
et le CSS.

```html
<header class="site-header">…</header>
<div id="promo"></div>
<article>
  <h1>Planter ses tomates en mai</h1>
  <img src="/img/tomates-1200.jpg" alt="Plants de tomates tuteurés">
  <p>…</p>
  <iframe src="https://video.example.com/embed/42" title="Démonstration du tuteurage"></iframe>
</article>
<script>
  fetch('/api/promo')
    .then((response) => response.json())
    .then((promo) => {
      document.querySelector('#promo').innerHTML = `<p class="promo">${promo.text}</p>`;
    });
</script>
```

```css
@font-face {
  font-family: 'Serif Display';
  src: url('/fonts/serif-display.woff2') format('woff2');
  font-display: swap;
}

h1 {
  font-family: 'Serif Display', serif;
  font-size: 2.5rem;
}

.promo {
  padding: 1rem;
  animation: slide-down 0.3s;
}

@keyframes slide-down {
  from {
    margin-top: -4rem;
  }
  to {
    margin-top: 0;
  }
}
```

:::solution
Causes : (1) image sans `width` ni `height` ; (2) `<iframe>` sans dimensions ; (3) bloc
promotionnel inséré en haut de page, sans place réservée, après une requête réseau ; (4) son
animation de `margin-top`, qui déplace tout ce qui suit ; (5) la police du titre en `swap`,
de dimensions différentes de `serif`. Au passage, `innerHTML` avec une donnée de l’API est
une faille XSS potentielle : `textContent` est plus sûr.

```html
<header class="site-header">…</header>
<div id="promo" class="promo-slot"></div>
<article>
  <h1>Planter ses tomates en mai</h1>
  <img src="/img/tomates-1200.jpg" width="1200" height="800" alt="Plants de tomates tuteurés">
  <p>…</p>
  <iframe class="video-embed" src="https://video.example.com/embed/42" loading="lazy"
    title="Démonstration du tuteurage"></iframe>
</article>
<script>
  fetch('/api/promo')
    .then((response) => response.json())
    .then((promo) => {
      const paragraph = document.createElement('p');
      paragraph.className = 'promo';
      paragraph.textContent = promo.text;
      document.querySelector('#promo').append(paragraph);
    });
</script>
```

```css
@font-face {
  font-family: 'Serif Display';
  src: url('/fonts/serif-display.woff2') format('woff2');
  font-display: optional; /* ou swap + police de secours ajustée */
}

img {
  max-width: 100%;
  height: auto;
}

.video-embed {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
}

.promo-slot {
  min-height: 4.5rem; /* hauteur du bloc promotionnel, vérifiée à la largeur la plus étroite */
}

.promo {
  padding: 1rem;
  animation: fade-in 0.3s;
}

@keyframes fade-in {
  from {
    opacity: 0;
    transform: translateY(-0.5rem);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
```

L’animation utilise désormais `opacity` et `transform`, qui ne déplacent pas la mise en
page. Le titre est l’élément le plus visible : précharger sa police avec
`<link rel="preload" … crossorigin>` aide `optional` à l’utiliser dès le premier
affichage. Vérifie avec l’onglet *Layout shifts* du panneau Performance, puis sur le
terrain : seules les données réelles diront si le 75e centile passe sous 0,1.

:::

## Récapitulatif

- Une **tâche longue** dépasse 50 ms ; elle retarde les interactions (délai d’entrée) ou
  leur affichage (traitement). L’affichage n’a lieu qu’**entre** deux tâches.
- **Moins de travail** : afficher moins d’éléments, un seul ajout au DOM
  (`DocumentFragment`, `replaceChildren`), *debounce* des frappes.
- **Pas de mise en page forcée** : toutes les lectures géométriques, puis toutes les
  écritures. Animer `transform` et `opacity`.
- **Découper** : `await Promise.resolve()` ne rend pas la main ; `scheduler.yield()`
  (Chrome, Edge, Firefox, pas Safari) avec repli sur `setTimeout`, par tranches de temps
  sous 50 ms ; afficher un retour visuel **puis** rendre la main.
- **Déplacer** un calcul pur très lourd dans un Web Worker.
- **CLS** : dimensions ou `aspect-ratio` pour tous les médias et intégrations ; place
  réservée (à la bonne hauteur) pour le contenu inséré, ou insertion sous la zone visible
  ou en superposition ; polices préchargées, `optional` ou police de secours ajustée.
