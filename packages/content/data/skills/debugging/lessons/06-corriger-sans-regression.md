---
title: Corriger sans régression, et les bugs classiques
summary: Écrire d’abord le test qui reproduit le bug, corriger la cause plutôt que le symptôme, retrouver l’origine d’une régression, et reconnaître les bugs que tout débutant rencontre.
durationMinutes: 60
sources:
  - title: Documentation Node.js — Test runner (node:test)
    url: https://nodejs.org/api/test.html
  - title: Git — git-bisect
    url: https://git-scm.com/docs/git-bisect
  - title: MDN — Égalité en JavaScript
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Guide/Equality_comparisons_and_sameness
  - title: MDN — Date
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Date
---

## La correction n’est pas la fin de l’enquête

Tu as observé, reproduit, réduit, et une hypothèse est confirmée. Restent trois étapes :
**corriger** la cause, **vérifier** que le bug a disparu sans en créer d’autre, **garder une
trace**. Un bug corrigé sans test revient souvent, quand quelqu’un réécrit la fonction : on
parle de **régression**, une fonctionnalité qui marchait ne marche plus.

Suivent la méthode « test d’abord », l’enquête sur l’origine d’une régression, puis les
bugs classiques des débutants : les reconnaître fait gagner des heures.

## Corriger la cause, pas le symptôme

Une bonne correction traite la **cause** démontrée, reste **minimale** (on ne réécrit pas
le module au passage) et **ne cache rien**. Les fausses corrections fréquentes, souvent
proposées par une IA pressée de faire taire le message, ont le même défaut : le programme ne
plante plus, mais reste faux, en silence.

| Fausse correction                                  | Ce qu’elle cache                                              |
| -------------------------------------------------- | ------------------------------------------------------------- |
| un `try…catch` vide ou qui renvoie `null`          | l’erreur et sa pile, donc la cause                            |
| une valeur par défaut (`?? 0`, `\|\| []`)          | une donnée absente ou mal convertie ; le calcul devient faux  |
| un nouvel essai automatique (*retry*)              | une erreur permanente (fichier absent) ou une vraie panne     |
| un `setTimeout` « pour laisser le temps »          | un `await` oublié ou une course entre deux opérations         |
| un cas particulier (`if (id === 42) …`)            | la règle générale qui est fausse pour d’autres entrées        |
| la modification du test qui échoue                 | la régression elle-même                                       |

Une valeur par défaut ou un nouvel essai sont parfois la bonne réponse, mais seulement pour
un cas **prévu par les règles** : « sans fichier de réglages, thème clair » ; « le service
de paiement répond parfois 503, on réessaie deux fois puis on abandonne en le signalant ».
La question à se poser : « Est-ce que je sais **pourquoi** cette valeur manque ou pourquoi
cette opération échoue ? » Si la réponse est non, l’enquête n’est pas finie.

## D’abord un test qui échoue

La méthode tient en cinq étapes : reproduire le bug par un **test automatisé** qui échoue,
vérifier qu’il échoue **pour la bonne raison**, corriger, relancer **toute** la suite de
tests, et garder le test. La compétence « Tester son code » la développe en détail ; voici le
minimum pour l’appliquer.

### Le minimum de node:test

Node.js intègre un lanceur de tests. Un test est une fonction qui appelle le code et vérifie
le résultat avec une **assertion** : si l’assertion est fausse, le test échoue et affiche
l’écart.

Signalement : « Dans le catalogue, la page 1 affiche les croissants au lieu des cafés. » Le
projet :

```json
{
  "type": "module",
  "private": true,
  "scripts": {
    "test": "node --test"
  }
}
```

```js
// src/pagination.js
// Renvoie les éléments de la page demandée (les pages sont numérotées à partir de 1).
export function getPage(list, page, pageSize) {
  return list.slice(page * pageSize, page * pageSize + pageSize);
}

export function pageCount(list, pageSize) {
  return Math.ceil(list.length / pageSize);
}
```

On écrit le test **avant** de toucher au code, dans `test/pagination.test.js` :

```js
// test/pagination.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPage, pageCount } from '../src/pagination.js';

const products = ['Café', 'Thé', 'Croissant', 'Jus', 'Tarte'];

test('compte les pages, la dernière pouvant être incomplète', () => {
  assert.equal(pageCount(products, 2), 3);
});

test('la page 1 contient les premiers produits', () => {
  assert.deepEqual(getPage(products, 1, 2), ['Café', 'Thé']);
});

test('la dernière page contient le reste', () => {
  assert.deepEqual(getPage(products, 3, 2), ['Tarte']);
});
```

`assert.equal` compare deux valeurs avec `===` ; `assert.deepEqual` compare le **contenu**
de deux tableaux ou objets. `node --test` trouve tout seul les fichiers en `.test.js`.

Pour vérifier qu’un code **lève** une erreur, `assert.throws` reçoit une **fonction**, qu’il
appelle lui-même, et une description de l’erreur attendue :

```js norun
test('refuse un texte vide', () => {
  assert.throws(() => JSON.parse(''), { name: 'SyntaxError', message: /Unexpected end/ });
});
```

Précise toujours le type (`name`) et, si besoin, le message (une expression régulière
suffit) : sans eux, **n’importe quelle** erreur fait passer le test, y compris la
`TypeError` du bug que tu cherches à corriger.

```bash
npm test
```

```text
✔ compte les pages, la dernière pouvant être incomplète (0.934019ms)
✖ la page 1 contient les premiers produits (1.89136ms)
✖ la dernière page contient le reste (0.332038ms)
ℹ tests 3
ℹ suites 0
ℹ pass 1
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 82.873928
```

`npm` affiche d’abord le nom du script lancé (`> node --test`). Le détail de chaque échec suit, par exemple :

```text
✖ la page 1 contient les premiers produits (1.89136ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected
  
    [
  +   'Croissant',
  +   'Jus'
  -   'Café',
  -   'Thé'
    ]
```

(Les durées varient à chaque exécution.) Les lignes `+` montrent ce que le code renvoie, les
lignes `-` ce qu’on attendait. Le test échoue **exactement** comme le signalement : la page 1
contient la deuxième page. C’est la preuve que le test reproduit le bon bug, et non une faute
de frappe dans le test. Un test qu’on n’a jamais vu échouer ne prouve rien : il passerait
peut-être aussi avec le bug.

Cause : les pages sont numérotées à partir de 1, mais l’indice de départ, `page * pageSize`,
les traite comme si elles partaient de 0. C’est une erreur **d’une unité** (*off-by-one*). Correction minimale :

```js
export function getPage(list, page, pageSize) {
  const start = (page - 1) * pageSize;
  return list.slice(start, start + pageSize);
}
```

`npm test` affiche alors trois `✔` et `ℹ pass 3`, `ℹ fail 0`.

### Toute la suite, puis garder le test

On relance **tous** les tests du projet, pas seulement le nouveau : une correction peut
casser un autre usage de la fonction. Si un ancien test échoue, demande-toi qui a raison. Un
ancien test qui encodait le bug se corrige en connaissance de cause ; un ancien test qui
exprime une règle juste signifie que ta correction est fausse. **Ne modifie jamais un test
seulement pour qu’il passe.**

Le nouveau test reste dans la suite : c’est un **test de non-régression**. Il est commité
**avec** la correction, et le message de commit résume le journal de débogage : symptôme,
cause, correction (« la page 1 affichait la page 2 : l’index de départ comptait les pages à
partir de 0 »).

## Retrouver l’origine d’une régression

« Ça marchait la semaine dernière. » Une régression a été introduite par un commit précis.
Le retrouver dit **ce qui** a changé et **pourquoi** (le message du commit), ce qui aide à
corriger sans casser l’intention de ce changement.

Premiers outils : `git log` liste les commits récents, `git diff` compare la dernière
version correcte connue à la version actuelle, `git log -p fichier` montre l’historique d’un
fichier.

Quand il y a trop de commits pour les lire, **`git bisect`** applique au temps la bissection
vue dans la leçon 3 : Git te place au milieu de l’intervalle entre un commit « bon » et un
commit « mauvais », tu indiques le verdict, et il coupe l’intervalle en deux, jusqu’au
premier commit fautif. Mieux : si un script ou un test donne le verdict par son **code de
sortie** (0 pour bon, 1 pour mauvais), Git l’exécute lui-même à chaque étape :

```bash
git bisect start HEAD v1.4.0          # mauvais commit, puis dernier bon connu
git bisect run node --test test/pagination.test.js
git bisect reset                      # revenir où l’on était
```

C’est une raison de plus d’écrire le test de reproduction **en premier** : il sert aussi
d’arbitre pour la bissection. Attention, le fichier de test doit exister à chaque commit
testé ; s’il est nouveau, garde-le hors du suivi de Git pendant la recherche. La compétence
« Git en équipe » (leçon « Annuler, retrouver et enquêter ») détaille `git bisect`, ses
verdicts et ses pièges : réfère-toi à elle avant de l’utiliser sur un vrai dépôt.

## Les bugs classiques

Ces bugs reviennent si souvent qu’il faut reconnaître leur **symptôme**. Pour chacun : un
exemple minimal, sa sortie, la correction.

### La comparaison avec ==

```js
const quantityInput = ''; // champ laissé vide
if (quantityInput == 0) {
  console.log('== : quantité nulle, article retiré');
}
console.log('' == 0, '0' == false, ' \n' == 0, null == 0, null == undefined);
console.log('' === 0, Number('') === 0);
```

```text
== : quantité nulle, article retiré
true true true false true
false true
```

`==` convertit les deux côtés avant de comparer, selon des règles surprenantes : la chaîne
vide et une chaîne d’espaces valent 0. Un champ vide est traité comme une quantité nulle.
Utilise toujours `===`, et convertis **explicitement** quand c’est ton intention. Remarque
que la conversion explicite `Number('')` donne aussi 0 : vérifie la chaîne vide à part.

### this perdu

Dans un fichier `this.js` :

```js
const formatter = {
  currency: 'EUR',
  format(cents) {
    return `${(cents / 100).toFixed(2)} ${this.currency}`;
  },
};

console.log(formatter.format(450));
console.log([450, 380].map(formatter.format));
```

```text
4.50 EUR
file:///home/lea/projet/this.js:4
    return `${(cents / 100).toFixed(2)} ${this.currency}`;
                                               ^

TypeError: Cannot read properties of undefined (reading 'currency')
    at format (file:///home/lea/projet/this.js:4:48)
    at Array.map (<anonymous>)
    at file:///home/lea/projet/this.js:9:24
```

(Pile coupée.) `this` dépend de la **façon dont la
fonction est appelée**, pas de l’endroit où elle est écrite. `formatter.format(450)` l’appelle
sur `formatter` ; `map(formatter.format)` passe la fonction seule, et `map` l’appelle sans
objet : en mode strict (modules ES, classes), `this` vaut `undefined`. Correction : une
fonction fléchée qui garde l’appel sur l’objet, `map((cents) => formatter.format(cents))`, ou
`formatter.format.bind(formatter)`. Le même piège touche les méthodes passées à `setTimeout`
ou à `addEventListener` ; dans ces cas, `this` ne vaut pas `undefined` mais un autre objet
(l’objet minuteur dans Node.js, `window` pour `setTimeout` dans le navigateur, l’élément
écouté pour `addEventListener`), et le bug peut rester silencieux.

### La mutation partagée

```js
const defaultOrder = { customer: null, items: [] };

function createOrder(customer) {
  const order = { ...defaultOrder }; // copie superficielle
  order.customer = customer;
  return order;
}

const first = createOrder('Léa');
first.items.push('Café');
const second = createOrder('Sam');
console.log(second);
console.log(defaultOrder.items);
console.log(first.items === second.items);
```

```text
{ customer: 'Sam', items: [ 'Café' ] }
[ 'Café' ]
true
```

Sam a un café qu’il n’a jamais commandé. La décomposition `{ ...defaultOrder }` crée un
nouvel objet, mais copie **la référence** du tableau `items` : toutes les commandes partagent
le même tableau. Le symptôme typique : « une donnée apparaît là où on ne l’a pas mise », ou
« le bug n’apparaît qu’à partir du deuxième appel ». Le test `===` le démontre. Correction :
créer un nouveau tableau à chaque appel (`return { customer, items: [] };`), ou copier en
profondeur avec `structuredClone(defaultOrder)`.

Certaines méthodes **modifient** le tableau sur lequel on les appelle : `sort`, `reverse`,
`splice`, `push`. Ainsi, `const sorted = prices.sort((a, b) => a - b)` trie aussi `prices`.
Quand l’original doit rester intact, utilise `toSorted`, `toReversed` ou `toSpliced`, qui
renvoient une copie.

### L’erreur d’une unité (off-by-one)

Dans un fichier `offbyone.js` :

```js
const products = ['Café', 'Thé', 'Croissant', 'Jus', 'Tarte'];
for (let i = 0; i <= products.length; i++) {
  console.log(i, products[i].toUpperCase());
}
```

```text
0 CAFÉ
1 THÉ
2 CROISSANT
3 JUS
4 TARTE
file:///home/lea/projet/offbyone.js:3
  console.log(i, products[i].toUpperCase());
                             ^

TypeError: Cannot read properties of undefined (reading 'toUpperCase')
    at file:///home/lea/projet/offbyone.js:3:30
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async node:internal/modules/esm/loader:647:26
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)

Node.js v24.21.0
```

Les indices vont de 0 à `length - 1` : la condition doit être `i < products.length`, ou mieux
`for (const product of products)`, qui n’a pas d’indice à gérer. Les erreurs d’une unité se
cachent aussi dans les numéros de page (vu plus haut), les intervalles (« jusqu’à 50 € » :
`<` ou `<=` ?) et les mois des dates : `getMonth()` renvoie 0 pour janvier et 11 pour
décembre. Teste toujours les **bornes** : premier élément, dernier, juste avant, juste après.

### L’await oublié

```js
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPrice(productId) {
  await wait(50); // simule une lecture en base
  return { coffee: 450, tea: 380 }[productId];
}

async function cartTotal(ids) {
  let total = 0;
  ids.forEach(async (id) => {
    total += await fetchPrice(id);
  });
  return total;
}

console.log(await cartTotal(['coffee', 'tea']));
```

```text
0
```

`forEach` appelle la fonction `async` pour chaque produit, mais **n’attend pas** les
promesses qu’elle renvoie : `return total` s’exécute avant l’arrivée des prix. Les additions
ont lieu plus tard, sur une variable que plus personne ne lit. Symptôme typique : une valeur
vide ou initiale, ou un résultat qui dépend de la vitesse (bug intermittent). Correction :
une boucle `for…of`, qui respecte `await` :

```js norun
async function cartTotal(ids) {
  let total = 0;
  for (const id of ids) {
    total += await fetchPrice(id); // la boucle attend chaque prix
  }
  return total;
}
```

Le programme affiche alors `830`. Autres formes : `getUser(id)` sans `await` donne une
promesse (et `if (promesse)` est toujours vrai) ; un `return promesse` dans un `try` échappe
au `catch`.

### La fermeture dans une boucle avec var

```js
for (var i = 1; i <= 3; i++) {
  setTimeout(() => console.log(`var : ${i}`), 0);
}
for (let j = 1; j <= 3; j++) {
  setTimeout(() => console.log(`let : ${j}`), 0);
}
```

```text
var : 4
var : 4
var : 4
let : 1
let : 2
let : 3
```

Une fonction garde l’accès aux variables de l’endroit où elle a été créée (une
**fermeture**, *closure*). Avec `var`, il n’existe qu’**une** variable `i` pour toute la
boucle, qui vaut 4 quand les rappels s’exécutent ; avec `let`, chaque tour a la sienne. Dans
une page : « tous les boutons font la même chose que le dernier ». Correction : `let`, jamais
`var`.

### Les conversions de types

```js
const quantity = '2'; // lu dans un champ ou un argument
console.log(quantity + 1, quantity * 3, quantity - 1);
console.log(Number(''), Number(' '), Number('12px'), parseInt('12px', 10), parseFloat('4,50'));
console.log('10' > '9', 10 > '9', [10, 9, 1].sort());
```

```text
21 6 1
0 0 NaN 12 4
false true [ 1, 10, 9 ]
```

Ce qui vient d’un formulaire, d’un attribut `data-*`, de la ligne de commande, de
l’environnement ou d’une URL est une **chaîne**. `+`
concatène dès qu’un côté est une chaîne, alors que `*` et `-` convertissent en nombre : le
même code « marche » pour une multiplication et pas pour une addition. `parseFloat('4,50')`
s’arrête à la virgule et renvoie 4 sans erreur.
Correction : convertir **une fois, à l’entrée**, avec `Number`, et vérifier le résultat
(`Number.isNaN`, chaîne vide).

### Les dates et les fuseaux horaires

Dans un fichier `dates.js` :

```js
const delivery = new Date('2026-12-06');
console.log(delivery.toISOString());
console.log(delivery.toLocaleDateString('fr-FR'));
console.log(delivery.getDate(), delivery.getMonth());
```

La variable d’environnement `TZ` choisit le fuseau horaire de Node.js :

```bash
TZ=Europe/Paris node dates.js
TZ=America/Montreal node dates.js
```

```text
2026-12-06T00:00:00.000Z
06/12/2026
6 11
2026-12-06T00:00:00.000Z
05/12/2026
5 11
```

Une chaîne de date **seule**, `'2026-12-06'`, est interprétée comme minuit **UTC**. À
Montréal, minuit UTC est encore le 5 décembre au soir : la livraison s’affiche la veille.
Avec une heure et sans fuseau, `'2026-12-06T00:00'`, la date est au contraire interprétée en
heure **locale**. Ces règles de la norme créent des bugs propres à certains fuseaux. Conseils :
échanger les instants en UTC (`2026-12-06T08:30:00Z`), construire une date locale à partir de
ses composants (`new Date(2026, 11, 6)`, mois de 0 à 11), tester avec plusieurs `TZ`.

## Pièges courants

- **Corriger sans test** : rien ne prouve que le bug a disparu, ni qu’il ne reviendra pas.
- **Écrire le test après la correction sans l’avoir vu échouer** : il ne prouve peut-être
  rien.
- **Lancer seulement le nouveau test** : la régression peut être ailleurs.
- **Modifier un test existant pour le faire passer**, sans justification.
- **Accepter une correction qui fait taire l’erreur** (catch vide, valeur par défaut, nouvel
  essai, délai) sans connaître la cause.
- **Croire qu’un bug « marche chez moi » est réglé** quand il dépend du fuseau horaire, des
  données ou de la vitesse.

## Exercices

### Exercice 1 — Le samedi qui n’en est pas un

Un client de Montréal signale : « Le site me propose une livraison le samedi 5 décembre,
alors que vous ne livrez pas le week-end. » Le module :

```js
// src/delivery.js
// Les livraisons n'ont pas lieu le week-end. date : chaîne 'AAAA-MM-JJ' saisie par le client.
export function isWeekend(date) {
  const day = new Date(date).getDay(); // 0 = dimanche, 6 = samedi
  return day === 0 || day === 6;
}
```

Écris d’abord deux tests (`'2026-12-05'` est un samedi, `'2026-12-07'` un lundi). Lance-les
avec `TZ=Europe/Paris node --test` puis `TZ=America/Montreal node --test`. Explique les
résultats, corrige, et vérifie dans les deux fuseaux.

:::solution
```js
// test/delivery.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWeekend } from '../src/delivery.js';

test('le samedi 5 décembre 2026 est un jour de week-end', () => {
  assert.equal(isWeekend('2026-12-05'), true);
});

test('le lundi 7 décembre 2026 est un jour ouvré', () => {
  assert.equal(isWeekend('2026-12-07'), false);
});
```

À Paris, les deux tests passent : voilà pourquoi personne n’a vu le bug. À Montréal, les deux
échouent (`false !== true` pour le samedi, `true !== false` pour le lundi). `new Date('2026-12-05')`
désigne minuit UTC, soit le vendredi 4 au soir à Montréal ; et le lundi 7 devient le
dimanche 6. Correction : construire une date **locale** à partir des composants.

```js
export function isWeekend(date) {
  const [year, month, day] = date.split('-').map(Number);
  const weekDay = new Date(year, month - 1, day).getDay(); // date locale ; mois de 0 à 11
  return weekDay === 0 || weekDay === 6;
}
```

Les deux tests passent dans les deux fuseaux (vérifié aussi avec `Asia/Tokyo` et
`Pacific/Auckland`). Remarque le `month - 1` : sans lui, une erreur d’une unité remplacerait
l’erreur de fuseau.
:::

### Exercice 2 — Reconnaître le bug classique

Pour chaque extrait, prévois la sortie, nomme le bug classique et corrige-le. Puis exécute
pour vérifier.

```js
class Counter {
  count = 0;
  increment() {
    this.count++;
  }
}
const counter = new Counter();
setTimeout(counter.increment, 10);
setTimeout(() => console.log('1.', counter.count), 50);

const items = [{ name: 'Café', price: 450 }, { name: 'Thé', price: 380 }];
console.log('2.', items.reduce((sum, item) => sum + item.price));

const handlers = [];
for (var i = 0; i < 3; i++) {
  handlers.push(() => i);
}
console.log('3.', handlers.map((handler) => handler()));

const scores = [12, 18, 9];
const ranking = scores.sort((a, b) => b - a);
console.log('4.', `premier score saisi : ${scores[0]}`);
```

:::solution
Sortie dans Node.js (le 1 arrive en dernier, à cause des délais) :

```text
2. [object Object]380
3. [ 3, 3, 3 ]
4. premier score saisi : 18
1. 0
```

1. **`this` perdu** : `setTimeout` appelle la méthode sans l’objet ; `this` n’est pas
   `counter`, le compteur reste à 0, sans aucune erreur. Correction :
   `setTimeout(() => counter.increment(), 10)` : affiche `1. 1`.
2. **Conversion de type** : sans valeur initiale, `reduce` part du premier élément, un objet ;
   l’objet converti en chaîne donne `[object Object]`, et `+` concatène. Correction :
   `reduce((sum, item) => sum + item.price, 0)` : affiche `2. 830`.
3. **Fermeture dans une boucle avec `var`** : une seule variable `i`, qui vaut 3 à la fin.
   Correction : `let i` : affiche `3. [ 0, 1, 2 ]`.
4. **Mutation partagée** : `sort` a trié `scores` lui-même. Correction :
   `scores.toSorted((a, b) => b - a)` : `scores[0]` reste 12.
:::

### Exercice 3 — Quelle correction choisir ?

Ce code plante avec `TypeError: Cannot read properties of undefined (reading 'price')`.
Quatre corrections sont proposées. Laquelle choisis-tu, et que reproches-tu aux autres ?

```js
function total(items) {
  let sum = 0;
  for (let i = 0; i <= items.length; i++) {
    sum += items[i].price;
  }
  return sum;
}
```

(a) `sum += items[i]?.price ?? 0;` (b) entourer la boucle d’un `try { … } catch {}` ;
(c) remplacer `<=` par `<` ; (d) ajouter `if (i === items.length) break;` en début de boucle.

:::solution
(c), qui corrige la **cause** : la boucle va un tour trop loin (mieux encore,
`for (const item of items)` supprime l’indice). (a) masquerait aussi un vrai article sans
prix, compté à 0 sans signal. (b) cache toute erreur et renvoie un total partiel comme s’il
était juste. (d) compense une condition fausse par un cas particulier : le défaut reste. Dans
tous les cas, ajoute un test : le total de deux articles, et celui d’une liste vide.
:::

## Récapitulatif

- Une bonne correction traite la cause démontrée, reste minimale et ne cache rien. Catch
  vide, valeur par défaut, nouvel essai, délai, cas particulier et test modifié sont des
  façons de masquer un symptôme.
- Test d’abord : un test `node:test` qui échoue comme le signalement, puis la correction, puis
  **toute** la suite. Le test reste, commité avec la correction et un message explicatif.
- Une régression se date avec `git log` et `git diff`, ou `git bisect run` avec le test comme
  arbitre (détails dans la compétence « Git en équipe »).
- Bugs classiques : `==` ; `this` perdu quand une méthode est passée seule ; mutation partagée
  et méthodes qui modifient ; erreur d’une unité ; `await` oublié et `forEach` asynchrone ;
  `var` dans une boucle ; chaînes non converties ; dates interprétées en UTC ou en local.
- Teste les bornes et, pour les dates, plusieurs fuseaux avec `TZ`.
