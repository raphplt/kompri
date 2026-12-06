---
title: Une méthode, et lire un message d’erreur
summary: Remplacer le débogage au hasard par une démarche en huit étapes, puis tirer tout ce qu’un message d’erreur et une pile d’appels ont à dire.
durationMinutes: 50
sources:
  - title: MDN — Error
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Error
  - title: MDN — Référence des erreurs JavaScript
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Errors
  - title: Documentation Node.js — Errors
    url: https://nodejs.org/api/errors.html
---

## Déboguer au hasard, déboguer avec méthode

Tu connais sans doute cette scène : un programme affiche un résultat faux. Tu ajoutes un
`console.log`, puis un deuxième, tu changes une ligne « pour voir », tu relances, tu
changes autre chose… Au bout d’une heure, le bug a disparu, mais tu ne sais pas pourquoi.
Pire : tu as peut-être laissé trois modifications inutiles et créé un nouveau problème.

Cette façon de faire a un nom : le débogage par **essais et erreurs**. Elle marche parfois sur
un petit script, jamais sur une vraie application. Un **bug** est un écart entre ce que le
programme fait et ce qu’il devrait faire. Le trouver est une **enquête** : on rassemble des
indices, on formule des suppositions précises, et on les vérifie une par une.

Cette compétence t’apprend cette enquête et ses outils : les messages d’erreur, la console,
le débogueur du navigateur et celui de Node.js, les journaux et les tests. Commençons par la
démarche, puis par l’indice le plus précieux et le plus souvent mal lu : le message d’erreur.

## La boucle de débogage

| Étape                  | Question à te poser                                          | Ce que tu produis                       |
| ---------------------- | ------------------------------------------------------------ | --------------------------------------- |
| 1. Observer            | Que se passe-t-il exactement ? Qu’attendais-je ?             | le symptôme, l’erreur complète          |
| 2. Reproduire          | Comment le déclencher à coup sûr ?                           | des étapes de reproduction              |
| 3. Réduire             | Quel est le plus petit cas qui le déclenche encore ?         | un cas minimal                          |
| 4. Formuler une hypothèse | Quelle cause expliquerait **tout** ce que j’observe ?     | une phrase vérifiable                   |
| 5. Tester l’hypothèse  | Quelle expérience la confirme ou la réfute ?                 | un résultat, **un changement à la fois** |
| 6. Corriger            | Quelle modification traite la **cause**, pas le symptôme ?   | une correction minimale                 |
| 7. Vérifier            | Le bug a-t-il disparu, sans en créer d’autre ?               | un test automatisé qui le prouve        |
| 8. Garder une trace    | Qu’ai-je appris, que dira le prochain qui tombera dessus ?   | un journal, un message de commit        |

Trois mots reviennent sans cesse et méritent d’être distingués :

- le **symptôme** est ce que tu vois : un plantage, un total faux, un bouton sans effet ;
- le **défaut** est la ligne de code (ou la donnée) qui est fausse ;
- la **cause** est la raison pour laquelle le défaut produit ce symptôme.

Le symptôme et le défaut sont rarement au même endroit. Un prix mal converti à la lecture
d’un formulaire peut faire planter l’affichage d’une facture trois fichiers plus loin.
Corriger l’endroit où ça plante, sans remonter à la cause, revient à masquer le symptôme :
le bug réapparaîtra ailleurs, sous une autre forme.

Les leçons suivantes détaillent chaque étape. Celle-ci se concentre sur l’étape 1 :
**observer**, et d’abord lire ce que le programme te dit quand il plante.

## L’anatomie d’un message d’erreur

Voici un petit projet de ticket de caisse, en modules ES comme dans tout le parcours. Crée un
dossier `comptoir` avec ces quatre fichiers.

`package.json` :

```json
{ "type": "module" }
```

`src/format.js` :

```js
export function formatPrice(cents) {
  return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}

export function formatLine(item) {
  const label = item.name.padEnd(12);
  return `${label} ${formatPrice(item.quantity * item.unitPrice)}`;
}
```

`receipt.js` :

```js
import { readFile } from 'node:fs/promises';
import { formatLine } from './src/format.js';

const items = JSON.parse(await readFile('cart.json', 'utf8'));
console.log(`${items.length} articles`);
for (const item of items) {
  console.log(formatLine(item));
}
```

`cart.json` :

```json
[
  { "name": "Café", "quantity": 2, "unitPrice": 450 },
  { "title": "Thé vert", "quantity": 1, "unitPrice": 380 }
]
```

```bash
node receipt.js
echo $?
```

```text
2 articles
Café         9,00 €
file:///home/lea/comptoir/src/format.js:6
  const label = item.name.padEnd(12);
                          ^

TypeError: Cannot read properties of undefined (reading 'padEnd')
    at formatLine (file:///home/lea/comptoir/src/format.js:6:27)
    at file:///home/lea/comptoir/receipt.js:7:15

Node.js v24.21.0
1
```

Avant de lire l’erreur, regarde ce qui s’est passé **avant** : deux lignes se sont affichées.
Le programme a donc lu le fichier, compté deux articles et formaté le premier. Le problème
concerne le **deuxième** article. C’est déjà un indice.

Le message lui-même a cinq parties.

1. **L’emplacement** : `file:///home/lea/comptoir/src/format.js:6`. Avec les modules ES,
   Node.js affiche le fichier sous forme d’URL `file://`. Le nombre après les deux-points est
   le numéro de ligne.
2. **La ligne fautive recopiée**, avec un `^` sous l’endroit précis où l’erreur s’est
   produite : ici sous `padEnd`, la propriété qu’on a tenté de lire.
3. **Le type et le message** : `TypeError: Cannot read properties of undefined (reading
   'padEnd')`. Traduction : « impossible de lire des propriétés de `undefined` (en lisant
   `padEnd`) ». Autrement dit, la valeur placée **avant** `.padEnd` vaut `undefined` : c’est
   `item.name`.
4. **La pile d’appels** (*stack trace*), les lignes qui commencent par `at`. Chacune donne
   une fonction et sa position `fichier:ligne:colonne`.
5. **La version de Node.js**, utile quand tu signales un bug à quelqu’un d’autre.

Le code de sortie `1` confirme l’échec : un script qui enchaîne d’autres commandes saura que
celle-ci a échoué.

:::tip[Lis le message en entier, mot à mot]
Le réflexe le plus rentable du débogage : lire le message **avant** de toucher au code. Il
dit presque toujours *quoi* (le type), *sur quelle valeur* (`undefined`), *en faisant quoi*
(`reading 'padEnd'`) et *où* (`format.js:6:27`). Ne te contente pas de « ça plante ».
:::

## Lire la pile d’appels

La pile d’appels est une photographie, prise au moment de l’erreur, de toutes les fonctions
en cours d’exécution. Elle se lit **de haut en bas**, du plus récent au plus ancien :

```text
    at formatLine (file:///home/lea/comptoir/src/format.js:6:27)
    at file:///home/lea/comptoir/receipt.js:7:15
```

- en haut, `formatLine`, la fonction où l’erreur a été **levée**, ligne 6, colonne 27 ;
- en dessous, son **appelant** : le code principal de `receipt.js` (sans nom de fonction,
  d’où l’absence de nom avant l’URL), ligne 7, colonne 15, c’est-à-dire l’appel
  `formatLine(item)`.

La position `fichier:ligne:colonne` se retrouve dans ton éditeur : la plupart permettent
d’aller à une ligne précise (souvent avec `Ctrl+G`), et le terminal intégré de l’éditeur rend
souvent ces chemins cliquables. Les colonnes comptent les caractères à partir de 1, espaces
d’indentation compris.

### Trouver la première ligne de ton code

Dans un vrai programme, la pile contient aussi du code qui n’est pas le tien. Exemple, avec
ce fichier `url.js` placé dans `comptoir` :

```js
function productUrl(path) {
  return new URL(path);
}
console.log(productUrl('/produits/42').href);
```

```text
node:internal/url:895
      href = bindingUrl.parse(input, base, true);
                        ^

TypeError: Invalid URL
    at new URL (node:internal/url:895:25)
    at productUrl (file:///home/lea/comptoir/url.js:2:10)
    at file:///home/lea/comptoir/url.js:4:13
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async node:internal/modules/esm/loader:647:26
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5) {
  code: 'ERR_INVALID_URL',
  input: '/produits/42'
}

Node.js v24.21.0
```

L’emplacement affiché en premier, `node:internal/url:895`, est dans Node.js lui-même. Ce
n’est pas là qu’il faut chercher : le code interne de Node.js n’est pas buggé, c’est ton
**appel** qui est incorrect. Les règles de tri :

- `node:internal/…` et `node:…` : le fonctionnement interne de Node.js, à sauter ;
- `node_modules/…` : une bibliothèque installée avec npm ; le défaut est presque toujours
  dans la façon dont tu l’appelles ;
- `<anonymous>` : une fonction native du moteur, comme `JSON.parse` ou `Array.map` ;
- `file:///…/ton-projet/…` hors de `node_modules` : **ton code**. La première ligne de ce
  type, en partant du haut, est l’endroit où ton programme a passé la main avec une valeur
  ou un appel incorrect.

Ici, c’est `url.js:2:10`, l’appel `new URL(path)`. Le bloc final entre accolades donne des
propriétés supplémentaires de l’erreur : `code: 'ERR_INVALID_URL'` et surtout
`input: '/produits/42'`. Le constructeur `URL` exige une adresse complète, ou une base en
second argument : `new URL(path, 'https://boutique.example')`.

:::note[Chemins avec ou sans file://]
Dans un script CommonJS (ancien format de modules, sans `"type": "module"`), Node.js affiche
des chemins ordinaires, comme `/home/lea/comptoir/total.js:4`, et la pile contient des lignes
`Module._compile`. Le principe de lecture est identique.
:::

## Les quatre types d’erreurs les plus courants

Le **type** de l’erreur oriente immédiatement l’enquête.

### ReferenceError : un nom inconnu

`ref.js` :

```js
const prices = [450, 380];
const total = prices.reduce((sum, price) => sum + price, 0);
console.log(totla);
```

```text
file:///home/lea/comptoir/ref.js:3
console.log(totla);
            ^

ReferenceError: totla is not defined
    at file:///home/lea/comptoir/ref.js:3:13
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async node:internal/modules/esm/loader:647:26
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)

Node.js v24.21.0
```

Tu utilises un nom qui n’existe pas dans la portée : faute de frappe, variable déclarée dans
un autre bloc, import oublié, ou objet propre au navigateur (`document`) utilisé dans
Node.js. Ton éditeur souligne souvent ces noms avant même l’exécution.

### TypeError : une opération impossible sur cette valeur

C’est l’erreur la plus fréquente. Elle signale qu’une valeur n’a pas le type attendu par
l’opération : lire une propriété de `undefined` ou de `null`, appeler quelque chose qui n’est
pas une fonction (`items.map is not a function` quand `items` est un objet), modifier une
constante. La question à te poser : **d’où vient cette valeur, et pourquoi n’est-elle pas ce
que je crois ?**

### SyntaxError : du code ou des données illisibles

Il en existe deux familles très différentes. La première se produit **avant l’exécution**
(`syn.js`) :

```js
console.log('Début');
const items = [
  { name: 'Café', quantity: 2 }
  { name: 'Thé', quantity: 1 },
];
console.log(items.length);
```

```text
file:///home/lea/comptoir/syn.js:4
  { name: 'Thé', quantity: 1 },
  ^

SyntaxError: Unexpected token '{'
```

(suivi de lignes `node:internal` sans intérêt). `Début` ne s’affiche jamais : Node.js n’a
pas pu lire le fichier, donc n’a exécuté **aucune** ligne. Le `^` montre où l’analyse s’est
bloquée, ce qui est souvent **juste après** le vrai défaut : ici, la virgule manque à la fin
de la ligne 3.

La seconde famille se produit **pendant l’exécution**, quand on analyse des données
(`json.js`) :

```js
console.log('Début');
const text = "{ name: 'Café' }";
const data = JSON.parse(text);
console.log(data);
```

```text
Début
<anonymous_script>:1
{ name: 'Café' }
  ^

SyntaxError: Expected property name or '}' in JSON at position 2 (line 1 column 3)
    at JSON.parse (<anonymous>)
    at file:///home/lea/comptoir/json.js:3:19
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async node:internal/modules/esm/loader:647:26
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)

Node.js v24.21.0
```

`Début` s’affiche cette fois : le code est valide, ce sont les **données** qui ne le sont
pas. Le JSON exige des guillemets doubles autour des noms de propriétés. La position donnée
(`position 2`, colonne 3) désigne le caractère fautif dans le texte analysé, pas dans ton
fichier : la ligne de ton code est plus bas, `json.js:3:19`.

### RangeError : une valeur hors des limites permises

`range.js` :

```js
function banner(title, width) {
  const padding = '-'.repeat(width - title.length);
  return `${title} ${padding}`;
}

console.log(banner('Menu', 20));
console.log(banner('Plats du jour et suggestions', 20));
```

```text
Menu ----------------
file:///home/lea/comptoir/range.js:2
  const padding = '-'.repeat(width - title.length);
                      ^

RangeError: Invalid count value: -8
    at String.repeat (<anonymous>)
    at banner (file:///home/lea/comptoir/range.js:2:23)
    at file:///home/lea/comptoir/range.js:7:13
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async node:internal/modules/esm/loader:647:26
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)

Node.js v24.21.0
```

Le type est le bon (un nombre), mais sa **valeur** est interdite : un titre de 28 caractères
dans une largeur de 20 donne `-8`. Le premier appel fonctionnait : le bug ne se déclenche
qu’avec certaines entrées. Autre `RangeError` classique, `Maximum call stack size exceeded` :
une fonction récursive qui ne s’arrête jamais, par exemple parce que les données forment une
boucle. La pile affiche alors la même ligne répétée.

| Type             | Signifie                                   | Première question                                |
| ---------------- | ------------------------------------------ | ------------------------------------------------ |
| `ReferenceError` | ce nom n’existe pas ici                    | faute de frappe, portée, import ?                |
| `TypeError`      | opération impossible sur ce type de valeur | d’où vient cette valeur `undefined` ou `null` ?  |
| `SyntaxError`    | code ou données illisibles                 | avant l’exécution (code) ou pendant (données) ?  |
| `RangeError`     | valeur hors des limites                    | quelle entrée produit cette valeur ?             |

Le message exact d’une erreur dépend du moteur : Chrome et Node.js partagent le moteur V8 et
affichent les mêmes textes, Firefox formule autrement. Le **type**, lui, est défini par la
norme ECMAScript et reste le même partout.

## L’endroit du plantage n’est pas la cause

Revenons au ticket de caisse. La pile désigne `format.js:6`. Faut-il corriger cette ligne ?
Une correction tentante serait :

```js
const label = (item.name ?? '').padEnd(12);
```

Le programme ne planterait plus… et afficherait une ligne sans nom, pour un article dont le
nom existe pourtant (`Thé vert`). C’est l’exemple type d’une correction qui **masque le
symptôme**. Remontons plutôt la chaîne : `item.name` vaut `undefined` ; `item` vient de la
boucle de `receipt.js` ; la boucle parcourt `cart.json` ; et dans `cart.json`, le deuxième
article a une propriété `title` au lieu de `name`. Le défaut est dans les **données**.

La bonne correction dépend du contexte, et c’est une décision, pas un réflexe : corriger le
fichier s’il s’agit d’une faute de saisie, ou adapter la lecture si une autre source produit
légitimement `title`. Dans les deux cas, il est utile qu’une donnée invalide soit **signalée
clairement et au plus tôt**.

### Écrire des erreurs qui aident

Tu peux toi-même lever des erreurs avec `throw`. Une bonne erreur dit ce qui est invalide et
montre la valeur en cause. Nouvelle version de `src/format.js` :

```js
export function formatPrice(cents) {
  return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}

export function formatLine(item) {
  if (typeof item.name !== 'string') {
    throw new TypeError(`Article sans nom : ${JSON.stringify(item)}`);
  }
  const label = item.name.padEnd(12);
  return `${label} ${formatPrice(item.quantity * item.unitPrice)}`;
}
```

```text
2 articles
Café         9,00 €
file:///home/lea/comptoir/src/format.js:7
    throw new TypeError(`Article sans nom : ${JSON.stringify(item)}`);
          ^

TypeError: Article sans nom : {"title":"Thé vert","quantity":1,"unitPrice":380}
    at formatLine (file:///home/lea/comptoir/src/format.js:7:11)
    at file:///home/lea/comptoir/receipt.js:7:15

Node.js v24.21.0
```

Le programme plante toujours, mais le message désigne maintenant la donnée fautive : plus
besoin d’enquête. C’est le principe d’**échouer tôt et bruyamment** (*fail fast*) : une
erreur claire au bon endroit vaut mieux qu’un résultat faux silencieux. Choisis le type qui
correspond : `TypeError` pour un mauvais type, `RangeError` pour une valeur hors limites,
`Error` pour le reste.

:::warning[Ne mets pas de secret dans un message d’erreur]
Un message d’erreur finit dans un terminal, un journal, parfois un outil de suivi partagé.
Afficher l’objet en cause est précieux pour un article de panier ; ce serait une fuite pour
un objet qui contient un mot de passe, un jeton ou des données personnelles. Choisis ce que
tu affiches.
:::

## Pièges courants

- **Lire seulement la dernière ligne visible du terminal.** La ligne `Node.js v24.21.0` ne
  dit rien ; l’information est au-dessus. Remonte jusqu’au début du message.
- **Chercher le défaut dans `node:internal` ou `node_modules`.** Cherche la première ligne
  de **ton** code, puis remonte vers ses appelants.
- **Corriger la ligne qui plante sans comprendre d’où vient la valeur.** Un `?? ''` ou un
  `if (!x) return` fait disparaître l’erreur, pas le bug.
- **Copier-coller le message dans un moteur de recherche avec ses chemins.** Garde le type
  et le message (`TypeError: Cannot read properties of undefined (reading 'padEnd')`), retire
  tes chemins et noms de fichiers personnels.
- **Prendre la position d’une `SyntaxError` pour l’emplacement exact du défaut.** L’analyseur
  signale l’endroit où il s’est bloqué, souvent juste après l’oubli.

## Exercices

### Exercice 1 — Interroger une pile

Un collègue t’envoie ceci, obtenu avec `node orders.js` :

```text
---
Commande 1
Total : 100 €
Remise : 10 €
---
file:///home/sam/boutique/src/discount.js:4
  return order.coupon.rate * order.total;
                      ^

TypeError: Cannot read properties of null (reading 'rate')
    at computeDiscount (file:///home/sam/boutique/src/discount.js:4:23)
    at summarize (file:///home/sam/boutique/src/summary.js:9:22)
    at file:///home/sam/boutique/orders.js:12:15
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async node:internal/modules/esm/loader:647:26
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)

Node.js v24.21.0
```

1. Quelle valeur est `null` ?
2. Dans quelle fonction l’erreur est-elle levée, et quelle fonction l’a appelée ?
3. Quelle ligne de quel fichier ouvres-tu en premier, puis en second ?
4. Que t’apprennent les lignes affichées avant l’erreur ?
5. Formule deux hypothèses de cause différentes.

:::solution
1. `order.coupon` : c’est la valeur placée avant `.rate`, la propriété qu’on lisait.
2. Levée dans `computeDiscount` (`discount.js`, ligne 4, colonne 23), appelée par
   `summarize` (`summary.js`, ligne 9, colonne 22), elle-même appelée par le code principal
   d’`orders.js` (ligne 12). Les trois dernières lignes `at` sont internes à Node.js.
3. D’abord `discount.js:4` pour voir l’opération, puis `summary.js:9` pour voir **quel
   objet** est passé à `computeDiscount` : c’est en remontant qu’on trouve d’où vient le
   `null`.
4. La première commande a été traitée entièrement, remise comprise : le code fonctionne
   donc pour certaines commandes. Le problème concerne la deuxième, qui a commencé à
   s’afficher (`---`) mais dont le résumé n’a pas abouti.
5. Exemples d’hypothèses vérifiables : « les commandes sans coupon ont `coupon: null` et
   `computeDiscount` ne prévoit pas ce cas » (vérification : afficher `order` pour la
   commande en cause) ; « `summarize` passe une commande partiellement chargée, dont le
   coupon n’est pas encore lu » (vérification : regarder comment `summarize` obtient la
   commande). Remarque que la première hypothèse ne dit pas encore s’il faut corriger
   `computeDiscount` ou les données : ce sont les règles métier qui le décident.
:::

### Exercice 2 — Classer sans exécuter

Pour chaque ligne, prévois le type d’erreur levée (ou « aucune »), puis vérifie avec Node.js
dans un fichier `.js` d’un dossier où `package.json` contient `"type": "module"`.

```js
const a = undefined;
a.length;                     // 1
JSON.parse('');               // 2
'abc'.repeat(Infinity);       // 3
const b = 1; b = 2;           // 4
calculate(3);                 // 5 (calculate n'est déclarée nulle part)
[1, 2, 3].at(10).toFixed(2);  // 6
```

Exécute chaque ligne séparément (commente les autres), sinon seule la première erreur
s’affiche.

:::solution
1. `TypeError: Cannot read properties of undefined (reading 'length')`.
2. `SyntaxError: Unexpected end of JSON input` : une chaîne vide n’est pas un JSON valide.
3. `RangeError: Invalid count value: Infinity`.
4. `TypeError: Assignment to constant variable.` : modifier une constante est une opération
   interdite sur cette liaison, d’où une `TypeError` (et non une `SyntaxError` : le code est
   bien formé).
5. `ReferenceError: calculate is not defined`.
6. `TypeError: Cannot read properties of undefined (reading 'toFixed')` : `at(10)` renvoie
   `undefined` pour un indice hors du tableau, sans lever d’erreur ; c’est l’appel suivant
   qui échoue.

Le cas 6 illustre une idée importante : la ligne qui plante n’est pas toujours celle qui a
produit la mauvaise valeur.
:::

### Exercice 3 — Une erreur qui aide

Cette fonction plante avec `TypeError: Cannot read properties of undefined (reading
'toFixed')` quand on lui passe un prix absent. Réécris-la pour qu’elle lève une erreur qui
désigne la valeur reçue, avec le type le plus adapté, et qu’elle refuse aussi les prix
négatifs. Vérifie avec `formatEuros(1250)`, `formatEuros(undefined)` et `formatEuros(-5)`.

```js
export function formatEuros(cents) {
  return `${(cents / 100).toFixed(2)} €`;
}
```

:::solution
```js
export function formatEuros(cents) {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`Montant en centimes attendu, reçu : ${cents}`);
  }
  if (cents < 0) {
    throw new RangeError(`Montant négatif : ${cents}`);
  }
  return `${(cents / 100).toFixed(2)} €`;
}
```

`formatEuros(1250)` renvoie `'12.50 €'`. `formatEuros(undefined)` lève
`TypeError: Montant en centimes attendu, reçu : undefined`. `formatEuros(-5)` lève
`RangeError: Montant négatif : -5`. `Number.isInteger` refuse aussi les chaînes comme
`'1250'` et les décimaux : les montants sont en centimes entiers. L’erreur est levée à
l’**entrée** de la fonction, là où la valeur arrive, ce qui épargne une enquête à la
personne qui la lira.
:::

## Récapitulatif

- Déboguer est une enquête en huit étapes : observer, reproduire, réduire, formuler une
  hypothèse, la tester un changement à la fois, corriger la cause, vérifier par un test,
  garder une trace.
- Distingue le symptôme (ce que tu vois), le défaut (ce qui est faux) et la cause (pourquoi
  l’un produit l’autre). Ils sont rarement au même endroit.
- Un message d’erreur Node.js donne l’emplacement, la ligne recopiée avec `^`, le type, le
  message et la pile d’appels ; regarde aussi ce qui s’est affiché avant.
- La pile se lit de haut en bas ; saute `node:internal`, `node_modules` et `<anonymous>`, et
  repère la première ligne de ton code au format `fichier:ligne:colonne`.
- `ReferenceError` : nom inconnu ; `TypeError` : opération impossible sur cette valeur ;
  `SyntaxError` : code illisible (rien ne s’exécute) ou données illisibles (pendant
  l’exécution) ; `RangeError` : valeur hors limites.
- Ne corrige pas la ligne qui plante sans remonter à l’origine de la valeur ; lève tes
  propres erreurs claires, tôt, sans secret dedans.
