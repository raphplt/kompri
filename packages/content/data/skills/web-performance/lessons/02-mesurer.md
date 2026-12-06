---
title: Mesurer et interpréter
summary: Mesurer une page avec les panneaux Réseau et Performance, Lighthouse et PerformanceObserver, puis interpréter des chiffres qui varient.
durationMinutes: 70
sources:
  - title: MDN — PerformanceObserver
    url: https://developer.mozilla.org/fr/docs/Web/API/PerformanceObserver
  - title: MDN — API Performance
    url: https://developer.mozilla.org/fr/docs/Web/API/Performance_API
  - title: MDN — LayoutShift
    url: https://developer.mozilla.org/en-US/docs/Web/API/LayoutShift
  - title: W3C — Event Timing API
    url: https://www.w3.org/TR/event-timing/
---

Optimiser sans mesurer, c’est deviner. On « optimise » une fonction qui prenait
2 millisecondes pendant qu’une image de 3 Mo bloque tout, ou on ajoute une bibliothèque
de cache qui ne change rien. La règle de ce cours est simple : **mesurer, changer une seule
chose, mesurer de nouveau**, dans les mêmes conditions.

Cette leçon te fait construire une page volontairement lente, le « laboratoire », puis la
mesurer avec quatre outils : le panneau Réseau, le panneau Performance, Lighthouse et du
code JavaScript dans la page. Les leçons suivantes corrigeront ses défauts un par un.

## Le laboratoire

Crée un projet `jardin-lab` avec Express 5 (`npm init -y`, `npm install express`, puis
`"type": "module"` dans `package.json`) :

```text
jardin-lab/
  package.json
  server.js
  public/
    slow.html
    css/slow.css
    js/heavy-widget.js
    js/slow-app.js
    img/jardin-original.jpg     une grande photo d’appareil (3000 px de large, quelques Mo)
    fonts/inter-full.woff2      une police complète au format WOFF2 (ici Inter, licence libre)
```

```js
// server.js — laboratoire de performance
import path from 'node:path';
import express from 'express';

const app = express();
app.use(express.static(path.join(import.meta.dirname, 'public')));
app.listen(3000, () => console.log('http://localhost:3000/slow.html'));
```

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Jardin partagé (lent)</title>
  <link rel="stylesheet" href="/css/slow.css">
  <script src="/js/heavy-widget.js"></script>
</head>
<body>
  <main>
    <h1>Jardin partagé</h1>
    <img class="hero" src="/img/jardin-original.jpg" loading="lazy" alt="Vue d’ensemble du jardin">
    <p>Bienvenue au jardin partagé du quartier. Chaque saison, une trentaine de familles cultivent ici leurs légumes.</p>
    <button id="filter" type="button">Afficher les parcelles</button>
    <p id="count"></p>
  </main>
  <script src="/js/slow-app.js"></script>
</body>
</html>
```

```css
@font-face {
  font-family: 'Inter';
  src: url('/fonts/inter-full.woff2') format('woff2');
}

body {
  margin: 0;
  font-family: 'Inter', sans-serif;
}

main {
  max-width: 60rem;
  margin: 0 auto;
  padding: 1rem;
}

.hero {
  width: 100%;
}

.banner {
  padding: 1rem;
  background: #fde68a;
}
```

```js norun
// heavy-widget.js — simule un script tiers qui calcule 400 ms au chargement
const start = performance.now();
while (performance.now() - start < 400) {
  // boucle active : le fil principal est occupé
}
```

```js
// slow-app.js — une bannière ajoutée après coup et un bouton lent

setTimeout(() => {
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.textContent = 'Inscriptions ouvertes pour la saison prochaine !';
  document.querySelector('main').prepend(banner); // insérée tout en haut
}, 1000);

document.querySelector('#filter').addEventListener('click', () => {
  const start = performance.now();
  while (performance.now() - start < 300) {
    // simule 300 ms de calcul synchrone (tri, filtrage…)
  }
  document.querySelector('#count').textContent = '2000 parcelles';
});
```

Lance `node server.js` et ouvre `http://localhost:3000/slow.html`. Sur ta machine, la page
semble sans doute correcte : le serveur est local, le réseau instantané. C’est exactement
le piège. Avant de lire la suite, essaie de repérer les défauts de cette page ; il y en a
au moins six.

:::warning[Mesurer dans de bonnes conditions]
- Ouvre la page dans une **fenêtre de navigation privée** : les extensions du navigateur
  exécutent leur propre code et faussent les mesures.
- Mesure une **version de production** de ton application (par exemple `vite build` puis
  le serveur de production), jamais un serveur de développement qui sert du code non
  optimisé.
- Un serveur local répond en quelques millisecondes : le TTFB réel de ton hébergement
  n’apparaît qu’en mesurant la version déployée.

:::

## Le panneau Réseau

Ouvre les outils de développement (F12), onglet **Network** (Réseau), puis recharge.

:::note[Les noms des menus changent]
Les outils de développement de Chrome évoluent à chaque version : un onglet peut être
renommé ou déplacé, un profil de réseau remplacé. Les noms cités ici sont ceux des versions
récentes, en anglais. S’ils diffèrent chez toi, cherche la fonction équivalente : elle
existe presque toujours sous un autre nom.

:::

### Deux réglages indispensables

- **Disable cache** : tant que les outils sont ouverts, le navigateur ignore son cache.
  Tu vois ainsi la page comme un **premier visiteur**. Décoche-le pour étudier une
  **visite répétée** (leçon 5).
- **Throttling** (limitation) : un menu de profils prédéfinis ralentit artificiellement
  le réseau (dans les versions récentes : *Fast 4G*, *Slow 4G*, *3G*, *Offline*). Choisis
  un profil lent comme *Slow 4G* et recharge : la photo met maintenant de longues secondes
  à arriver.

### Lire la liste des requêtes

| Colonne     | Ce qu’elle t’apprend                                                                       |
| ----------- | ------------------------------------------------------------------------------------------ |
| Name        | La ressource demandée                                                                      |
| Status      | `200`, `304`, `404`…                                                                       |
| Type        | `document`, `stylesheet`, `script`, `font`, `jpeg`…                                       |
| Size        | Octets **transférés** (en-têtes compris) ; avec les grandes lignes, aussi la taille décompressée |
| Priority    | La priorité donnée par le navigateur (`Highest`, `High`, `Low`…)                          |
| Waterfall   | Quand la requête a commencé et combien de temps elle a duré                               |

Clique sur une requête puis sur l’onglet **Timing** : la durée est découpée en phases.
*Queueing* et *Stalled* (la requête attend son tour), *Waiting (TTFB)* (le serveur
réfléchit), *Content Download* (les octets arrivent). Une longue phase *Content Download*
signale un fichier trop lourd ; une longue attente *Waiting (TTFB)*, un serveur lent.

Sur la page du laboratoire, la cascade (*waterfall*) raconte déjà l’histoire : la photo
pèse plusieurs mégaoctets, elle n’est demandée qu’après la feuille de style et le script,
et la police complète pèse elle aussi plus de 150 Kio.

## Le panneau Performance

Onglet **Performance**. Il a deux usages.

### Les mesures en direct

À l’ouverture, le panneau affiche les **mesures locales** de la page en cours : LCP et CLS
tout de suite, INP dès que tu interagis. Chaque valeur est colorée selon les seuils
(bon, à améliorer, mauvais). Les onglets **Interactions** et **Layout shifts** listent
chaque interaction et chaque décalage, avec l’élément concerné. Clique sur « Afficher les
parcelles » : une interaction d’environ 300 ms apparaît, en orange.

Les réglages de capture permettent aussi de **ralentir le processeur** (par exemple
*4x slowdown* : tout le JavaScript s’exécute quatre fois plus lentement). C’est
indispensable : ton ordinateur est bien plus rapide que le téléphone moyen.

### Enregistrer une trace

- Le bouton **Record and reload** enregistre un chargement complet, puis s’arrête quelques
  secondes après la fin.
- Le bouton **Record** enregistre ce que tu fais : clique dessus, utilise la page, arrête.

La trace montre une ligne **Network** (les requêtes), une ligne **Main** (le fil principal)
et des repères (FCP, LCP…). Dans la ligne Main, chaque bloc gris est une **tâche** ; en
dessous, les fonctions appelées. Les **tâches longues** sont marquées d’un triangle rouge,
et leur partie au-delà de 50 ms est hachurée de rouge. Sur le laboratoire, tu en vois une
de 400 ms au chargement (`heavy-widget.js`) et une de 300 ms au clic.

Sous la trace, les onglets **Bottom-up** (quelles fonctions consomment le plus de temps au
total), **Call tree** (quelles activités racines provoquent le travail) et **Event log**
(les activités dans l’ordre) aident à trouver le coupable. Dans les versions récentes, un
volet **Insights** placé à côté de la trace propose des diagnostics : requête qui bloque le
rendu, découverte tardive de l’image LCP, décalages et leurs causes.

## Lighthouse

**Lighthouse** est un outil de Google qui charge la page dans un environnement contrôlé,
mesure, puis produit un rapport avec un score et des recommandations. Il est intégré aux
outils de développement de Chrome (onglet **Lighthouse** : mode *Navigation*, appareil
*Mobile*, catégorie *Performance*) et existe en ligne de commande :

```bash
npx lighthouse http://localhost:3000/slow.html --only-categories=performance --view
```

Il faut un Chrome ou un Chromium installé. `--view` ouvre le rapport HTML à la fin ;
`--preset=desktop` mesure en configuration ordinateur.

### Ce qu’il simule

En mode mobile, Lighthouse émule un écran de téléphone de 412 × 823 pixels CSS et
**simule** un réseau lent (150 ms d’aller-retour, environ 1,6 Mbit/s) et un processeur
**quatre fois plus lent**. Il ne ralentit pas vraiment la page : il la charge à pleine
vitesse, puis **calcule** ce qu’auraient été les temps dans ces conditions. Ces réglages
sont ceux de Lighthouse 13 ; ils peuvent évoluer d’une version à l’autre.

### Le score

Le score de performance (0 à 100) est une **moyenne pondérée** de cinq mesures, chacune
convertie en note :

| Mesure                          | Poids | Ce qu’elle mesure                                                  |
| ------------------------------- | ----- | ------------------------------------------------------------------ |
| First Contentful Paint (FCP)    | 10 %  | Premier contenu affiché                                            |
| Speed Index (SI)                | 10 %  | Vitesse à laquelle la zone visible se remplit                      |
| Largest Contentful Paint (LCP)  | 25 %  | Plus grand élément affiché                                         |
| Total Blocking Time (TBT)       | 30 %  | Somme des parties au-delà de 50 ms des tâches longues, après le FCP |
| Cumulative Layout Shift (CLS)   | 25 %  | Stabilité visuelle                                                 |

L’INP n’y figure pas : sans utilisateur, pas d’interaction. Le **TBT** sert d’indice : une
tâche de 400 ms ajoute 350 ms de blocage, deux tâches de 40 ms n’ajoutent rien.

### Lire un rapport

Voici les résultats obtenus avec Lighthouse 13.7 et Chromium sur le laboratoire, puis sur
une version corrigée (`final.html`, construite au fil des leçons 3 à 6). Tes valeurs
seront différentes : elles dépendent de la photo, de la police, de la machine.

| Mesure             | `slow.html` | `final.html` |
| ------------------ | ----------- | ------------ |
| Score              | 69          | 100          |
| FCP                | 2,6 s       | 0,8 s        |
| LCP                | 18,1 s      | 1,1 s        |
| TBT                | 0 ms        | 0 ms         |
| CLS                | 0,083       | 0            |
| Poids total        | 3 471 Kio   | 46 Kio       |

Trois enseignements, qui valent pour tous les rapports :

1. **Le score cache les catastrophes.** Un LCP de 18 secondes (note nulle) coexiste avec un
   score de 69, parce que TBT et CLS sont bons et pèsent ensemble 55 % du score. Regarde toujours les mesures, pas
   seulement le score.
2. **Le TBT ne voit pas tout.** Il vaut 0 ms alors que `heavy-widget.js` occupe le fil
   principal 400 ms : cette tâche a lieu **avant** le premier affichage. Elle retarde le
   FCP, mais le TBT ne compte que ce qui suit le FCP.
   Le rapport la signale ailleurs : *Reduce JavaScript execution time* (1,6 s, soit
   400 ms × 4 avec le processeur simulé) et *Render-blocking requests*.
3. **Les diagnostics pointent les causes.** Sur `slow.html`, le rapport listait notamment
   *Improve image delivery* (économie estimée : 3 255 Kio), *LCP request discovery* (l’image
   LCP est en `loading="lazy"` et découverte tard), *Image elements do not have explicit
   width and height*, *Avoid enormous network payloads* et *Render-blocking requests*.
   Les titres sont en anglais dans la plupart des installations.

### Une mesure ne suffit pas

Cinq exécutions de Lighthouse sur la même page, sans rien changer, ont donné ces LCP :

```js
// Cinq exécutions de Lighthouse sur slow.html (LCP en millisecondes)
const runs = [18079, 18079, 10205, 18154, 10279];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const min = Math.min(...runs);
const max = Math.max(...runs);
console.log(`min ${min} ms, max ${max} ms, écart ${max - min} ms`);
console.log(`médiane : ${median(runs)} ms`);
```

Sortie :

```text
min 10205 ms, max 18154 ms, écart 7949 ms
médiane : 18079 ms
```

Le CLS a varié lui aussi (de 0,083 à 0,087) selon le moment exact où la bannière arrivait.
Les causes de variabilité sont nombreuses : autres programmes sur la machine, ordre
d’arrivée des réponses, minuteurs, cache du système. D’où trois règles :

- lance **plusieurs mesures** (au moins trois, cinq c’est mieux) et compare les
  **médianes** ;
- compare avant/après **dans les mêmes conditions** : même machine, même version de
  Lighthouse, même réseau simulé, rien d’autre en cours ;
- ne cherche pas à « gagner des points » : une différence de 3 points entre deux mesures
  isolées n’est pas un résultat.

## Mesurer depuis la page : PerformanceObserver

Les outils ne voient que ta machine. Pour comprendre ce qui se passe **chez les
visiteurs**, la page peut se mesurer elle-même. Le navigateur publie des **entrées de
performance** (*performance entries*) : une par mesure LCP, par décalage, par tâche longue,
par interaction lente. Un `PerformanceObserver` reçoit ces entrées au fur et à mesure.

```js norun
// vitals-observer.js — à charger en premier dans <head>, pendant le développement
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    const tag = entry.element ? entry.element.tagName.toLowerCase() : 'élément retiré';
    console.log(`LCP candidat : ${Math.round(entry.startTime)} ms (${tag} ${entry.url})`);
  }
}).observe({ type: 'largest-contentful-paint', buffered: true });

let layoutShiftTotal = 0;
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.hadRecentInput) continue; // juste après un clic : attendu, ignoré
    layoutShiftTotal += entry.value;
    console.log(`décalage : ${entry.value.toFixed(4)} (total ${layoutShiftTotal.toFixed(4)})`);
  }
}).observe({ type: 'layout-shift', buffered: true });

new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.log(`tâche longue : ${Math.round(entry.duration)} ms, à ${Math.round(entry.startTime)} ms`);
  }
}).observe({ type: 'longtask', buffered: true });

new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (!entry.interactionId) continue; // pas une interaction (survol, etc.)
    const inputDelay = entry.processingStart - entry.startTime;
    const processing = entry.processingEnd - entry.processingStart;
    const presentation = entry.startTime + entry.duration - entry.processingEnd;
    console.log(
      `${entry.name} : ${entry.duration} ms (entrée ${Math.round(inputDelay)}, ` +
        `traitement ${Math.round(processing)}, présentation ${Math.round(presentation)})`,
    );
  }
}).observe({ type: 'event', buffered: true, durationThreshold: 16 });
```

Points importants :

- `observe({ type, buffered: true })` : `buffered` livre aussi les entrées **déjà
  produites** avant l’appel, utile pour un script chargé un peu tard.
- Pour les entrées LCP, `startTime` est le moment de l’affichage, `element` l’élément
  (`null` s’il a été retiré du DOM), `url` l’adresse de l’image (vide pour du texte).
- `hadRecentInput` vaut `true` pour un décalage dans les 500 ms qui suivent une
  interaction : on l’exclut, comme le fait le calcul officiel.
- Une entrée `event` décrit un événement (`pointerdown`, `click`, `keydown`…) dont la durée
  dépasse `durationThreshold`. Les événements d’une même interaction partagent le même
  `interactionId`. La durée est arrondie à 8 ms près, pour des raisons de sécurité.
- Ce script additionne tous les décalages, ce qui simplifie le calcul : le CLS officiel ne
  garde que la pire fenêtre de session.

Ajoute `<script src="/js/vitals-observer.js"></script>` en tête de `<head>` dans
`slow.html`. Voici la console obtenue dans Chromium (fenêtre de 412 pixels, réseau limité
à environ 1,6 Mbit/s avec 150 ms de latence), après un clic sur le bouton :

```text
tâche longue : 400 ms, à 350 ms
LCP candidat : 764 ms (button )
décalage : 0.0404 (total 0.0404)
décalage : 0.0294 (total 0.0698)
LCP candidat : 2008 ms (p )
décalage : 0.0174 (total 0.0872)
LCP candidat : 17860 ms (img http://localhost:3000/img/jardin-original.jpg)
tâche longue : 301 ms, à 20422 ms
pointerdown : 304 ms (entrée 1, traitement 0, présentation 303)
pointerup : 304 ms (entrée 2, traitement 0, présentation 302)
click : 304 ms (entrée 2, traitement 300, présentation 2)
```

Chaque ligne s’explique :

- Le premier candidat LCP est… le **bouton**. Le titre et le paragraphe existent, mais
  leur texte est **invisible** : le navigateur attend la police Inter avant de le dessiner.
  Le bouton, lui, est visible, car les boutons n’héritent pas de `font-family` par défaut et
  utilisent une police système.
- À 2 008 ms, la police est arrivée : le paragraphe devient le candidat.
- À 17 860 ms, la photo de plusieurs mégaoctets est enfin affichée : c’est le LCP.
- Les décalages viennent de l’image sans dimensions et de la bannière insérée en haut.
- Pour le clic, l’interaction regroupe trois événements ; sa durée est la plus grande
  (304 ms). Le traitement de 300 ms est dans le gestionnaire `click`, et l’affichage
  suivant attend la fin de ce gestionnaire : d’où la « présentation » de 303 ms de
  `pointerdown`.

Tes nombres seront différents ; l’ordre des événements et leurs causes, non.

### Compatibilité

Toutes ces entrées ne sont pas disponibles partout. D’après les tables de compatibilité de
MDN :

| Type d’entrée               | Chrome, Edge | Firefox        | Safari          |
| --------------------------- | ------------ | -------------- | --------------- |
| `largest-contentful-paint`  | oui          | oui (122+)     | oui (26.2+)     |
| `event` (Event Timing)      | oui          | oui (`interactionId` : 144+) | oui (26.2+) |
| `layout-shift`              | oui          | non            | non             |
| `longtask`                  | oui          | non            | non             |

Teste la présence d’un type avant de l’observer, par exemple avec
`PerformanceObserver.supportedEntryTypes.includes('layout-shift')` : un navigateur qui ne
le connaît pas ignore simplement la demande, et ton code croirait à tort qu’il n’y a eu
aucun décalage. Et garde en tête que les
données de terrain sur le CLS ne viennent, aujourd’hui, que des navigateurs basés sur
Chromium.

## Mesurer ton propre code : `performance.mark` et `measure`

Pour chronométrer un traitement précis, l’API Performance fournit des **marques** et des
**mesures**. Elles apparaissent aussi dans la ligne *Timings* du panneau Performance.

```js
// Mesurer la durée d’un traitement avec l’API Performance
const products = Array.from({ length: 50000 }, (_, i) => ({
  name: `Produit ${i}`,
  price: (i * 7919) % 1000,
}));

performance.mark('sort-start');
const sorted = [...products].sort((a, b) => a.price - b.price);
performance.mark('sort-end');

const measure = performance.measure('tri des produits', 'sort-start', 'sort-end');
console.log(`premier prix : ${sorted[0].price}, dernier prix : ${sorted.at(-1).price}`);
console.log(`${measure.name} : ${measure.duration.toFixed(1)} ms`);
console.log(measure.duration > 50 ? 'tâche longue (> 50 ms)' : 'sous le seuil des 50 ms');
```

Sortie obtenue avec Node.js 24 (la durée varie d’une exécution à l’autre) :

```text
premier prix : 0, dernier prix : 999
tri des produits : 9.6 ms
sous le seuil des 50 ms
```

`performance.now()` et les marques utilisent une horloge précise et **monotone**, qui ne
recule jamais, contrairement à `Date.now()` qui suit l’horloge système. Rappelle-toi qu’un
traitement de 10 ms sur ton ordinateur peut en prendre 40 sur un téléphone modeste.

## Collecter des données de terrain

Pour connaître l’expérience réelle de tes visiteurs, il faut envoyer les mesures à ton
serveur. Calculer soi-même un INP ou un CLS exact demande de gérer de nombreux cas
(fenêtres de session, onglet en arrière-plan, retour en arrière). La bibliothèque
`web-vitals`, publiée par l’équipe Chrome, s’en charge : `npm install web-vitals`.

```js
// rum.js — mesures de terrain envoyées au serveur (chargé en type="module")
import { onCLS, onINP, onLCP } from 'web-vitals';

function send(metric) {
  const body = JSON.stringify({
    name: metric.name, // 'LCP', 'INP' ou 'CLS'
    value: metric.value,
    rating: metric.rating, // 'good', 'needs-improvement' ou 'poor'
    page: location.pathname,
  });
  // sendBeacon survit à la fermeture de l’onglet, contrairement à un fetch ordinaire
  navigator.sendBeacon('/api/vitals', body);
}

onLCP(send);
onINP(send);
onCLS(send);
```

Sans outil de construction comme Vite, importe directement le fichier
`node_modules/web-vitals/dist/web-vitals.js`, copié dans `public/` et chargé par son URL.
Côté serveur :

```js norun
// À ajouter dans server.js, avant express.static
app.post('/api/vitals', express.text(), (req, res) => {
  let metric;
  try {
    metric = JSON.parse(req.body);
  } catch {
    return res.status(400).end();
  }
  // En production : stocker en base (nom, valeur, page, date), sans donnée personnelle
  console.log(metric.name, metric.value, metric.rating, metric.page);
  res.status(204).end();
});
```

`sendBeacon` envoie une chaîne avec le type `text/plain`, d’où `express.text()`. Les
fonctions `onLCP`, `onINP` et `onCLS` appellent `send` au moment où la valeur est connue,
en général quand la page passe en arrière-plan (changement d’onglet, fermeture). Journal
du serveur obtenu sur `slow.html` sans limitation réseau, après un clic puis un passage
en arrière-plan :

```text
LCP 552 good /slow.html
INP 304 needs-improvement /slow.html
CLS 0.08344613904323388 good /slow.html
```

Sans réseau limité, le LCP paraît bon : tu vois pourquoi les mesures de terrain, prises sur
de vrais réseaux, sont indispensables. Avec ces données en base, tu calcules le 75e
centile par page et par type d’appareil, comme dans la leçon précédente.

:::note[Les données de Chrome]
Google publie aussi des données de terrain agrégées, issues des utilisateurs de Chrome qui
l’ont accepté, pour les sites suffisamment visités (le *Chrome UX Report*). L’outil en
ligne PageSpeed Insights les affiche à côté d’un rapport Lighthouse. Pour un petit site ou
une page récente, ces données n’existent pas : seule ta propre collecte te renseigne.

:::

## Pièges courants

- **Mesurer avec un serveur de développement** : le code n’est ni minifié ni découpé comme
  en production ; les chiffres ne veulent rien dire.
- **Oublier de ralentir** : sans limitation du réseau et du processeur, presque toutes les
  pages paraissent rapides sur un ordinateur de développeur.
- **Comparer deux mesures isolées** : la variabilité dépasse souvent l’effet d’une petite
  modification. Médiane de plusieurs mesures.
- **Viser le score** : un 100 en laboratoire ne garantit pas de bonnes données de terrain,
  et l’INP n’est pas dans le score.
- **Laisser le cache activé sans le savoir** : la deuxième visite est bien plus rapide que
  la première. Sache laquelle tu mesures.
- **Observer `layout-shift` sans tester sa prise en charge** : tes statistiques de CLS ne
  couvriront que les navigateurs basés sur Chromium.

## Exercices

### Exercice 1 : reproduire et lire

Construis le laboratoire, puis :

1. Dans le panneau Réseau, avec *Disable cache* et *Slow 4G*, note la ressource la plus
   lourde, sa priorité et la durée de sa phase *Content Download*.
2. Dans le panneau Performance, active un ralentissement du processeur de 4x, enregistre un
   chargement avec *Record and reload* et trouve la tâche longue de `heavy-widget.js`.
   Combien de temps dure-t-elle maintenant, et pourquoi ?
3. Lance trois fois Lighthouse en ligne de commande et calcule la médiane du LCP.

:::solution
1. La photo `jardin-original.jpg`, de loin : plusieurs mégaoctets, alors que tout le reste
   pèse quelques kilo-octets (sauf la police, environ 150 Kio). Dans Chromium, elle est
   demandée en dernier, avec la priorité `Low`, puis passe à `High` quand le navigateur
   constate qu’elle est visible (avec les grandes lignes, la colonne Priority montre les
   deux valeurs). Avec *Slow 4G* (de l’ordre de 1,5 Mbit/s), sa phase *Content Download*
   dure une vingtaine de secondes pour un peu plus de 3 Mo.
2. La tâche dure environ 400 ms, **pas** 1 600 ms : la boucle de `heavy-widget.js` s’arrête
   quand `performance.now()` a avancé de 400 ms, quelle que soit la vitesse du processeur.
   C’est une limite de la simulation : un vrai calcul (un tri, un rendu) serait, lui,
   quatre fois plus long. Lighthouse, qui multiplie les durées mesurées, affiche 1,6 s
   pour ce script.
3. Commande à lancer trois fois, puis lire `largest-contentful-paint` dans le rapport :

```bash
npx lighthouse http://localhost:3000/slow.html --only-categories=performance --output=json --output-path=run1.json
```

La médiane de trois valeurs est celle du milieu une fois triées. Si les trois valeurs sont
très différentes, la page a un comportement instable : c’est en soi une information.

:::

### Exercice 2 : surveiller les tâches longues

Écris un script de développement qui affiche, pour chaque tâche longue, sa durée et la
partie « bloquante » (au-delà de 50 ms), puis le total bloquant depuis le chargement. Il ne
doit rien faire dans un navigateur qui ne connaît pas les entrées `longtask`.

:::solution
```js norun
// long-tasks.js — à charger en premier dans <head>, en développement
if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
  let totalBlocking = 0;

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const blocking = entry.duration - 50; // seule la partie au-delà de 50 ms bloque
      totalBlocking += blocking;
      console.log(
        `tâche longue de ${Math.round(entry.duration)} ms à ${Math.round(entry.startTime)} ms, ` +
          `bloquante ${Math.round(blocking)} ms (total ${Math.round(totalBlocking)} ms)`,
      );
    }
  }).observe({ type: 'longtask', buffered: true });
} else {
  console.log('Entrées longtask non prises en charge par ce navigateur');
}
```

Sur `slow.html`, la console affiche d’abord une tâche d’environ 400 ms (bloquante 350 ms),
puis une de 300 ms à chaque clic. Ce total ressemble au TBT de Lighthouse, mais ce n’en est
pas un : le TBT ne compte que du FCP jusqu’au moment où la page devient interactive, et
avec un processeur simulé plus lent.

:::

### Exercice 3 : interpréter un rapport

Un collègue t’envoie ce résumé de rapport Lighthouse mobile pour une page de blog :
score 91, FCP 1,1 s, LCP 2,2 s, TBT 40 ms, CLS 0,02. Pourtant, les données de terrain
collectées avec `web-vitals` donnent au 75e centile : LCP 3,4 s, INP 420 ms, CLS 0,19.
Propose trois explications plausibles à ces écarts et une action pour chacune.

:::solution
Exemples d’explications défendables :

1. **INP** : Lighthouse ne mesure pas l’INP ; le TBT ne concerne que le chargement. Les
   visiteurs interagissent avec quelque chose de lent (commentaires, recherche, menu).
   Action : enregistrer une trace avec le panneau Performance et un processeur ralenti en
   reproduisant les interactions, et collecter l’`interactionId` et la cible des
   interactions lentes.
2. **CLS** : Lighthouse s’arrête peu après le chargement ; les décalages se produisent plus
   tard (publicité, bandeau de consentement, contenu chargé au défilement), ou seulement
   chez les visiteurs qui défilent. Action : observer les entrées `layout-shift` avec leurs
   `sources`, faire défiler la page en laboratoire.
3. **LCP** : les visiteurs réels ont des réseaux et des téléphones plus lents, arrivent par
   des redirections, ou voient une autre image principale (page d’article différente de
   celle testée), ou le serveur de production est plus lent que le serveur testé. Action :
   tester la page la plus visitée, en production, et relever l’élément LCP sur le
   terrain (`entry.element`, `entry.url`).

L’idée clé : le laboratoire est **une** visite simulée, le terrain est la réalité. On juge
avec le terrain, on diagnostique avec le laboratoire.

:::

## Récapitulatif

- Mesurer, changer **une** chose, mesurer de nouveau, dans les **mêmes conditions** ;
  navigation privée, version de production, réseau et processeur ralentis.
- Panneau **Réseau** : *Disable cache* pour un premier visiteur, *Throttling* pour un
  réseau lent, colonnes Size et Priority, onglet Timing (TTFB, téléchargement).
- Panneau **Performance** : mesures en direct (LCP, CLS, INP), ralentissement du
  processeur, *Record and reload*, tâches longues marquées en rouge, onglets Bottom-up et
  Insights.
- **Lighthouse** simule un mobile lent et calcule un score pondéré (FCP, SI, LCP, TBT,
  CLS) ; lis les mesures et les diagnostics, pas seulement le score ; médiane de plusieurs
  exécutions.
- **PerformanceObserver** reçoit les entrées `largest-contentful-paint`, `layout-shift`,
  `longtask` et `event` (avec `buffered: true`) ; vérifie leur prise en charge.
- `performance.mark` et `measure` chronomètrent ton code ; `web-vitals` et `sendBeacon`
  collectent les données de terrain.
