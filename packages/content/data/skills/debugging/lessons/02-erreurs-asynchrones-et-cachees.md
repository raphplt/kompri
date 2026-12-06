---
title: Erreurs asynchrones, causes et erreurs avalées
summary: Lire la pile d’une erreur survenue après un await, reconnaître un rejet de promesse non géré dans Node.js et le navigateur, chaîner les erreurs avec cause et débusquer celles qu’un catch fait disparaître.
durationMinutes: 50
sources:
  - title: MDN — Error.prototype.cause
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Error/cause
  - title: MDN — L’évènement unhandledrejection
    url: https://developer.mozilla.org/fr/docs/Web/API/Window/unhandledrejection_event
  - title: Documentation Node.js — process (événement unhandledRejection)
    url: https://nodejs.org/api/process.html
  - title: Documentation Node.js — Errors
    url: https://nodejs.org/api/errors.html
---

## Quand l’erreur arrive plus tard

Lire un fichier, interroger une API, attendre une base de données : ces opérations prennent
du temps, et JavaScript ne les attend pas en bloquant tout. Il continue, puis reprend le
travail quand le résultat arrive. C’est l’**asynchrone**. Pour le débogage, cela pose trois
problèmes :

- l’erreur se produit **après** que la fonction qui a lancé l’opération a rendu la main : la
  pile d’appels peut être incomplète ;
- une erreur qui n’est attrapée par personne ne se manifeste pas toujours au même endroit,
  ni de la même façon dans Node.js et dans le navigateur ;
- un `try…catch` mal placé peut **faire disparaître** une erreur, et avec elle le seul
  indice dont tu disposais.

Rappel de ce que tu as vu avec Node.js : une opération asynchrone renvoie une **promesse**,
un objet qui représente un résultat à venir. `await` attend ce résultat dans une fonction
`async` (ou au premier niveau d’un module). Si l’opération échoue, la promesse est
**rompue** (on dit aussi *rejetée*) et `await` lève l’erreur, qu’un `try…catch` peut
attraper. Une fonction `async` renvoie elle-même une promesse, rompue si une erreur s’en
échappe. Les exemples de cette leçon utilisent cette fonction utilitaire, qui renvoie une
promesse tenue après `ms` millisecondes :

```js
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```

## Lire une pile qui traverse des await

`async-stack.js`, dans le dossier `comptoir` de la leçon précédente :

```js
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchStock(productId) {
  await wait(50); // simule un appel réseau
  const stock = { 1: 12, 2: 0 };
  return stock[productId].toString();
}

async function renderProduct(productId) {
  const stock = await fetchStock(productId);
  return `Produit ${productId} : ${stock} en stock`;
}

console.log(await renderProduct(1));
console.log(await renderProduct(3));
```

```text
Produit 1 : 12 en stock
file:///home/lea/comptoir/async-stack.js:8
  return stock[productId].toString();
                          ^

TypeError: Cannot read properties of undefined (reading 'toString')
    at fetchStock (file:///home/lea/comptoir/async-stack.js:8:27)
    at async renderProduct (file:///home/lea/comptoir/async-stack.js:12:17)
    at async file:///home/lea/comptoir/async-stack.js:17:13

Node.js v24.21.0
```

Au moment de l’erreur, `fetchStock` reprend après son `await wait(50)` : techniquement,
`renderProduct` n’est plus « sur la pile », elle est en attente. Pourtant la pile l’affiche,
précédée du mot **`async`**. Le moteur reconstitue la chaîne des `await` : `fetchStock` a été
attendue par `renderProduct` (ligne 12), elle-même attendue par le code principal (ligne 17).
La lecture est la même que pour une pile ordinaire : de haut en bas, première ligne de ton
code, puis les appelants.

### Avec then, la chaîne disparaît

Le même programme écrit avec `.then()` (`then-stack.js`) :

```js
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fetchStock(productId) {
  return wait(50).then(() => {
    const stock = { 1: 12, 2: 0 };
    return stock[productId].toString();
  });
}

function renderProduct(productId) {
  return fetchStock(productId).then((stock) => `Produit ${productId} : ${stock} en stock`);
}

renderProduct(3).then(console.log);
```

```text
file:///home/lea/comptoir/then-stack.js:8
    return stock[productId].toString();
                            ^

TypeError: Cannot read properties of undefined (reading 'toString')
    at file:///home/lea/comptoir/then-stack.js:8:29

Node.js v24.21.0
```

Une seule ligne : une fonction anonyme, ligne 8. Ni `fetchStock`, ni `renderProduct`, ni
l’appel d’origine. La reconstitution de la pile suit les `await` (et `Promise.all`, comme on
va le voir), pas les rappels passés à `.then()`.
C’est une raison concrète, en plus de la lisibilité, de préférer `async`/`await`.

### return await et Promise.all

`all.js` :

```js
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPrice(productId) {
  await wait(20);
  if (productId === 2) throw new Error(`Prix introuvable pour le produit ${productId}`);
  return 100 * productId;
}

async function loadPrices(ids) {
  return Promise.all(ids.map((id) => fetchPrice(id)));
}

console.log(await loadPrices([1, 2, 3]));
```

`Promise.all` lance toutes les promesses du tableau et attend qu’elles soient toutes tenues ;
si l’une échoue, la promesse globale échoue avec la même erreur. La pile obtenue :

```text
Error: Prix introuvable pour le produit 2
    at fetchPrice (file:///home/lea/comptoir/all.js:7:30)
    at runNextTicks (node:internal/process/task_queues:65:5)
    at listOnTimeout (node:internal/timers:644:9)
    at process.processTimers (node:internal/timers:618:7)
    at async Promise.all (index 1)
    at async file:///home/lea/comptoir/all.js:15:13
```

`at async Promise.all (index 1)` indique **quel élément** a échoué : l’indice 1 du tableau,
donc le produit 2. Mais `loadPrices` n’apparaît pas : elle a renvoyé la promesse sans
l’attendre, et elle était déjà terminée. Avec `return await Promise.all(…)` à la ligne 12,
la pile devient :

```text
Error: Prix introuvable pour le produit 2
    at fetchPrice (file:///home/lea/comptoir/all.js:7:30)
    at runNextTicks (node:internal/process/task_queues:65:5)
    at listOnTimeout (node:internal/timers:644:9)
    at process.processTimers (node:internal/timers:618:7)
    at async Promise.all (index 1)
    at async loadPrices (file:///home/lea/comptoir/all.js:12:10)
    at async file:///home/lea/comptoir/all.js:15:13
```

(Les deux sorties sont précédées de l’en-tête habituel et suivies de la version de Node.js.)
Le maillon manquant est revenu. Quand une pile semble « sauter » une fonction, cherche un
`return` de promesse sans `await`, ou un `.then()`.

:::note[Les minuteurs coupent la pile]
Une fonction passée à `setTimeout` s’exécute dans une tâche à part : sa pile ne contient que
la machinerie interne des minuteurs, jamais la fonction qui a programmé le délai. Pour la même
raison, un `try…catch` placé autour de `setTimeout` n’attrape pas une erreur levée plus tard
dans le rappel. En débogage, une pile qui commence par `listOnTimeout` ou
`process.processTimers` signale un code lancé par un minuteur.
:::

### Les erreurs d’entrée-sortie

`enoent.js` :

```js
import { readFile } from 'node:fs/promises';

async function loadCart(path) {
  const text = await readFile(path, 'utf8');
  return JSON.parse(text);
}

const cart = await loadCart('panier.json');
console.log(cart);
```

```text
node:internal/fs/promises:1345
  return new FileHandle(await PromisePrototypeThen(
                        ^

Error: ENOENT: no such file or directory, open 'panier.json'
    at async open (node:internal/fs/promises:1345:25)
    at async readFile (node:internal/fs/promises:1996:14)
    at async loadCart (file:///home/lea/comptoir/enoent.js:4:16)
    at async file:///home/lea/comptoir/enoent.js:8:14 {
  errno: -2,
  code: 'ENOENT',
  syscall: 'open',
  path: 'panier.json'
}

Node.js v24.21.0
```

L’en-tête pointe dans Node.js : saute-le. La première ligne de ton code est
`enoent.js:4:16`. Les erreurs du système de fichiers et du réseau portent des propriétés très
utiles : `code` (`ENOENT` : fichier introuvable, `EACCES` : permission refusée…), `syscall`
(l’opération système) et `path`. Remarque que `path` vaut `'panier.json'`, un chemin
**relatif** : il est résolu depuis le dossier où tu as **lancé** la commande, pas celui du
script. Une hypothèse à vérifier aussitôt : « je n’ai pas lancé `node` depuis le bon
dossier ».

## Les rejets de promesse non gérés

Une promesse rompue que personne n’attend avec `await` ni ne traite avec `.catch()` est un
**rejet non géré** (*unhandled rejection*).

### Dans Node.js : le processus s’arrête

Par défaut, Node.js 24 affiche l’erreur et **arrête le processus** avec le code de sortie 1.
Pour un serveur, c’est un plantage complet. Le cas le plus déroutant est celui d’une
promesse rompue avec autre chose qu’un objet `Error` (`reject-string.js`) :

```js
function checkCoupon(code) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (code === 'BIENVENUE') resolve(10);
      else reject('coupon inconnu');
    }, 50);
  });
}

checkCoupon('NOEL').then((rate) => console.log(`Remise : ${rate} %`));
```

```text
node:internal/process/promises:392
      new UnhandledPromiseRejection(reason);
      ^

UnhandledPromiseRejection: This error originated either by throwing inside of an async function without a catch block, or by rejecting a promise which was not handled with .catch(). The promise rejected with the reason "coupon inconnu".
    at throwUnhandledRejectionsMode (node:internal/process/promises:392:7)
    at processPromiseRejections (node:internal/process/promises:475:17)
    at process.processTicksAndRejections (node:internal/process/task_queues:106:37) {
  code: 'ERR_UNHANDLED_REJECTION'
}

Node.js v24.21.0
```

Aucune ligne de ton code dans la pile : une chaîne de caractères n’a pas de pile d’appels.
Le seul indice est le texte `"coupon inconnu"`, qu’il faut chercher dans tout le projet. Deux
règles en découlent :

1. **rejette toujours avec un objet `Error`** : `reject(new Error('coupon inconnu'))`. La
   pile pointe alors vers la ligne du `reject` ;
2. **chaque promesse a un responsable** : elle est attendue avec `await` dans une fonction
   dont l’appelant gère l’erreur, ou terminée par un `.catch()`.

### Dans le navigateur : la page continue

Le même code dans une page (script module) n’arrête rien : la page reste utilisable, et la
console affiche, dans Chromium :

```text
Uncaught (in promise) coupon inconnu
```

Et pour l’exemple `renderProduct(3)` de tout à l’heure, lancé sans `await` depuis un module
de la page servie sur `localhost:8000` :

```text
Uncaught (in promise) TypeError: Cannot read properties of undefined (reading 'toString')
    at fetchStock (http://localhost:8000/stock.js:8:27)
    at async renderProduct (http://localhost:8000/stock.js:12:17)
```

« Uncaught (in promise) » signifie « non attrapée, dans une promesse ». Les positions sont
des URL `http://` : ce sont celles des fichiers servis. Le libellé exact varie selon le
navigateur (Firefox formule autrement), mais tous signalent le rejet non géré dans la
console. Le danger est l’inverse de Node.js : rien ne plante, l’utilisateur voit un
« Chargement… » éternel, et seule une console ouverte révèle le problème.

Le navigateur émet aussi un événement `unhandledrejection` sur `window`. On peut l’écouter
pour signaler ces erreurs (à un service de suivi, par exemple) :

```js
window.addEventListener('unhandledrejection', (event) => {
  console.error('Rejet non géré :', event.reason);
});
```

`event.reason` contient la valeur du rejet. Appeler `event.preventDefault()` dans cet
écouteur supprime le message par défaut de la console : ne le fais que si tu signales
l’erreur autrement. L’équivalent Node.js, `process.on('unhandledRejection')`, est présenté
dans la leçon consacrée au débogage de Node.js.

## Chaîner les erreurs avec cause

Une erreur de bas niveau manque souvent de contexte. `SyntaxError: Expected double-quoted
property name in JSON` : quel fichier ? Pour quelle opération ? À l’inverse, remplacer
l’erreur par un message de haut niveau fait perdre le détail technique. L’option **`cause`**
du constructeur `Error` garde les deux (`cause.js`) :

```js
import { readFile } from 'node:fs/promises';

async function loadSettings(path) {
  try {
    const text = await readFile(path, 'utf8');
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Impossible de charger les réglages depuis ${path}`, { cause: error });
  }
}

const settings = await loadSettings('settings.json');
console.log(settings);
```

Avec un `settings.json` qui contient une virgule de trop :

```json
{ "theme": "sombre", }
```

```text
file:///home/lea/comptoir/cause.js:8
    throw new Error(`Impossible de charger les réglages depuis ${path}`, { cause: error });
          ^

Error: Impossible de charger les réglages depuis settings.json
    at loadSettings (file:///home/lea/comptoir/cause.js:8:11)
    at async file:///home/lea/comptoir/cause.js:12:18 {
  [cause]: SyntaxError: Expected double-quoted property name in JSON at position 21 (line 1 column 22)
      at JSON.parse (<anonymous>)
      at loadSettings (file:///home/lea/comptoir/cause.js:6:17)
      at async file:///home/lea/comptoir/cause.js:12:18
}

Node.js v24.21.0
```

Le message principal dit **ce qu’on essayait de faire** et sur quel fichier ; le bloc
`[cause]` dit **ce qui a échoué techniquement**, avec sa propre pile. Le caractère 22 de la
ligne 1 est l’accolade fermante, rencontrée là où le JSON attendait un nouveau nom de
propriété après la virgule. Dans ton code, la cause est accessible par `error.cause`.
Les navigateurs récents prennent aussi en charge cette option ; leur console affiche la
cause selon leur propre présentation.

## Les erreurs avalées

Le bug le plus difficile à trouver est celui qui ne produit **aucune** erreur. Le coupable
habituel : un `catch` qui attrape tout et ne dit rien. Exemple, `swallow.js` :

```js
import { readFile } from 'node:fs/promises';

async function loadSettings(path) {
  try {
    const text = await readFile(path, 'utf8');
    return JSON.parse(text);
  } catch {
    return { theme: 'clair' }; // réglages par défaut
  }
}

const settings = await loadSettings('settings.json');
console.log(`Thème : ${settings.theme}`);
```

```text
Thème : clair
```

Le code de sortie est 0. L’intention était raisonnable : sans fichier de réglages, utiliser
des valeurs par défaut. Mais ce `catch` attrape **tout** : fichier absent, permission
refusée, JSON invalide, et même une faute de frappe dans le code du `try`. Ici, le fichier
existe et demande le thème sombre ; à cause de la virgule de trop, l’utilisateur obtient le
thème clair, sans le moindre message. Il signalera « mes réglages ne sont pas pris en
compte », et l’enquête commencera sans aucun indice.

La correction consiste à **n’attraper que ce qu’on sait traiter** (`swallow-fixed.js`) :

```js
import { readFile } from 'node:fs/promises';

const defaultSettings = { theme: 'clair' };

async function loadSettings(path) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return defaultSettings; // absence prévue : valeurs par défaut
    throw error; // autre problème (droits, disque…) : on ne le cache pas
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Réglages illisibles dans ${path}`, { cause: error });
  }
}

console.log(`Sans fichier : ${(await loadSettings('absent.json')).theme}`);
const settings = await loadSettings('settings.json');
console.log(`Thème : ${settings.theme}`);
```

```text
Sans fichier : clair
file:///home/lea/comptoir/swallow-fixed.js:16
    throw new Error(`Réglages illisibles dans ${path}`, { cause: error });
          ^

Error: Réglages illisibles dans settings.json
    at loadSettings (file:///home/lea/comptoir/swallow-fixed.js:16:11)
    at async file:///home/lea/comptoir/swallow-fixed.js:21:18 {
  [cause]: SyntaxError: Expected double-quoted property name in JSON at position 21 (line 1 column 22)
      at JSON.parse (<anonymous>)
      at loadSettings (file:///home/lea/comptoir/swallow-fixed.js:14:17)
      at async file:///home/lea/comptoir/swallow-fixed.js:21:18
}

Node.js v24.21.0
```

Le cas prévu (fichier absent) donne les valeurs par défaut ; le cas imprévu (fichier
corrompu) échoue bruyamment avec un message qui désigne le fichier. Remarque aussi que le
`try` ne contient plus qu’**une** opération : plus un `try` est court, moins il risque
d’attraper une erreur qui ne le concerne pas.

### Les catch qui informent mal

Entre le `catch` vide et la bonne gestion, il existe des variantes qui détruisent une partie
de l’information :

| Dans le catch                          | Ce qui est perdu                                        |
| -------------------------------------- | ------------------------------------------------------- |
| rien, ou `return null`                 | tout : l’erreur n’a jamais existé                       |
| `console.log('Erreur')`                | le type, le message, la pile ; le flux d’erreur         |
| `console.error(error.message)`         | la pile d’appels et la cause                            |
| `throw new Error('Échec du chargement')` | l’erreur d’origine, si `cause` n’est pas transmise   |
| `console.error(error)` puis on continue | rien dans le journal, mais le programme poursuit avec un état peut-être incohérent |

Quand tu journalises une erreur, passe l’**objet** entier à `console.error(error)` : Node.js
et les navigateurs affichent alors le type, le message, la pile et la cause. Et demande-toi
toujours si le programme peut vraiment continuer après.

:::warning[Les valeurs de secours cachent aussi des erreurs]
`price ?? 0`, `Number(value) || 0`, `items ?? []` ne sont pas des `catch`, mais ils ont le
même effet quand la valeur manquante est anormale : le calcul continue avec un zéro, et le
total est faux sans aucun message. Une valeur par défaut doit correspondre à un cas
**prévu** par les règles métier, pas servir à faire taire une erreur.
:::

## Pièges courants

- **Lancer une fonction `async` sans `await` ni `.catch()`** : son échec devient un rejet non
  géré. Dans Node.js, le processus s’arrête ; dans le navigateur, l’erreur reste dans la
  console.
- **Rejeter avec une chaîne** : `reject('erreur')` ou `throw 'erreur'` ne donnent aucune pile.
  Utilise toujours `new Error(…)`.
- **Écrire `return promesse` dans un `try`** : le `catch` ne voit pas l’échec, et la pile
  perd la fonction. Écris `return await promesse`.
- **Un `try` qui englobe toute une fonction** : il attrape aussi tes fautes de frappe.
  Raccourcis-le à l’opération qui peut échouer de façon prévue.
- **Conclure « le code ne plante pas, donc ce n’est pas une erreur »** : cherche les `catch`
  vides et les valeurs de secours sur le trajet de la donnée.

## Exercices

### Exercice 1 — La fonction absente de la pile

Ce programme échoue. Enregistre-le dans `user.js`, exécute-le, lis la pile, et explique
pourquoi `getUserName` n’y apparaît pas. Réécris `getUserName` pour qu’elle apparaisse.

```js
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchUser(id) {
  await wait(30);
  if (id !== 1) throw new Error(`Utilisateur ${id} introuvable`);
  return { id, name: 'Léa' };
}

async function getUserName(id) {
  return fetchUser(id).then((user) => user.name);
}

console.log(await getUserName(2));
```

:::solution
Sortie (en-tête et version de Node.js omis) :

```text
Error: Utilisateur 2 introuvable
    at fetchUser (file:///home/lea/comptoir/user.js:7:23)
    at async file:///home/lea/comptoir/user.js:15:13
```

`getUserName` renvoie la promesse produite par `.then()` sans l’attendre : quand l’erreur
survient, elle est déjà terminée, et le moteur ne peut pas la rattacher à la chaîne. On la
remplace par :

```js
async function getUserName(id) {
  const user = await fetchUser(id);
  return user.name;
}
```

La pile devient :

```text
Error: Utilisateur 2 introuvable
    at fetchUser (file:///home/lea/comptoir/user.js:7:23)
    at async getUserName (file:///home/lea/comptoir/user.js:12:16)
    at async file:///home/lea/comptoir/user.js:16:13
```

Les numéros de ligne changent un peu car la fonction a maintenant deux lignes. Écrire
seulement `return await fetchUser(id).then((user) => user.name);` fait aussi apparaître
`getUserName` (ligne 12, colonne 10), mais mélanger `await` et `.then()` nuit à la
lecture. L’essentiel : chaque `await` ajoute son maillon `at async …` à la pile.
:::

### Exercice 2 — Le catch qui ment

Un collègue t’affirme : « La lecture de la commande ne plante jamais, regarde, j’ai mis un
`try`. » Identifie les erreurs que ce code peut cacher, puis réécris-le pour que seul le cas
« commande inexistante » donne `null`, et que les autres échecs remontent avec le chemin du
fichier.

```js
import { readFile } from 'node:fs/promises';

export async function loadOrder(id) {
  try {
    const text = await readFile(`orders/${id}.json`, 'utf8');
    const order = JSON.parse(text);
    order.total = order.items.reduce((sum, item) => sum + item.price, 0);
    return order;
  } catch (error) {
    console.log('Erreur');
    return null;
  }
}
```

:::solution
Ce `catch` cache : un fichier illisible (`EACCES`), un JSON invalide (`SyntaxError`), une
commande sans `items` (`TypeError` sur `reduce`) et toute faute de frappe dans le bloc. Dans
tous ces cas, l’appelant reçoit `null` comme si la commande n’existait pas, et le journal
contient seulement « Erreur », sur la sortie standard.

```js
import { readFile } from 'node:fs/promises';

export async function loadOrder(id) {
  const path = `orders/${id}.json`;
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null; // commande inexistante : cas prévu
    throw error;
  }
  let order;
  try {
    order = JSON.parse(text);
  } catch (error) {
    throw new Error(`Commande illisible dans ${path}`, { cause: error });
  }
  order.total = order.items.reduce((sum, item) => sum + item.price, 0);
  return order;
}
```

Le calcul du total est sorti des `try` : une commande sans `items` lève une `TypeError`
qui montre la ligne exacte, au lieu d’être transformée en « commande inexistante ». En
production, l’identifiant devrait aussi être validé (un `id` comme `../secret` sortirait du
dossier `orders`) : la compétence sur Node.js a montré comment vérifier un nom de fichier
fourni.
:::

### Exercice 3 — Node.js ou navigateur ?

Pour chaque situation, dis ce qui se passe et ce que tu vois : (a) dans Node.js, une fonction
`async` qui lève une erreur est appelée sans `await` au premier niveau d’un script ;
(b) la même chose dans un module chargé par une page ; (c) dans Node.js, une promesse rompue
avec `reject(404)`.

:::solution
(a) Rejet non géré : Node.js affiche l’erreur, sa pile, et arrête le processus avec le code
de sortie 1. (b) La page continue de fonctionner ; la console affiche « Uncaught (in
promise) » suivi de l’erreur et de sa pile (libellé de Chromium, il varie selon le
navigateur). Sans console ouverte, personne ne voit rien. (c) Node.js s’arrête aussi, mais le
message est une `UnhandledPromiseRejection` générique qui cite seulement la raison (`404`),
sans aucune ligne de ton code : impossible de savoir d’où vient le rejet sans chercher dans
tout le projet. D’où la règle : toujours rejeter avec `new Error(…)`.
:::

## Récapitulatif

- À travers les `await`, la pile reconstitue la chaîne d’appels : les lignes `at async …`
  se lisent comme une pile ordinaire. Avec `.then()`, les rappels de minuteurs ou un
  `return` de promesse sans `await`, des maillons disparaissent.
- `at async Promise.all (index N)` désigne l’élément qui a échoué.
- Les erreurs système portent `code`, `syscall` et `path` : lis-les avant de chercher plus
  loin.
- Un rejet non géré arrête Node.js (code 1) et laisse la page continuer dans le navigateur
  (« Uncaught (in promise) » dans la console). Rejette toujours avec un objet `Error`.
- `new Error(message, { cause })` ajoute le contexte sans perdre l’erreur d’origine ; Node.js
  l’affiche dans un bloc `[cause]`.
- Un `catch` vide, un message générique ou une valeur de secours font disparaître l’indice.
  N’attrape que ce que tu sais traiter, avec un `try` court, et laisse remonter le reste.
