---
title: Les outils de développement du navigateur
summary: Exploiter la console au-delà de console.log, suspendre l’exécution avec des points d’arrêt pour avancer pas à pas, et lire les requêtes dans l’onglet Réseau.
durationMinutes: 60
sources:
  - title: Chrome for Developers — Pause your code with breakpoints
    url: https://developer.chrome.com/docs/devtools/javascript/breakpoints
  - title: Firefox Source Docs — Debugger
    url: https://firefox-source-docs.mozilla.org/devtools-user/debugger/index.html
  - title: Chrome for Developers — Network features reference
    url: https://developer.chrome.com/docs/devtools/network/reference
  - title: MDN — debugger
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Statements/debugger
---

## Arrêter de deviner ce que fait le code

Avec `console.log`, tu choisis **à l’avance** ce que tu veux voir, puis tu relances. Si tu as
mal choisi, tu recommences. Les outils de développement du navigateur permettent mieux :
**suspendre** l’exécution à une ligne précise, regarder **toutes** les variables à cet
instant, avancer instruction par instruction, et voir chaque requête envoyée au serveur avec
sa réponse.

Ces outils s’ouvrent avec **F12** ou **Ctrl+Maj+I** (**Cmd+Option+I** sur macOS). Chrome,
Edge et Firefox proposent les mêmes fonctions, parfois sous des noms un peu différents :
**Console**, **Sources** (Firefox : **Débogueur**) et **Réseau**. Les libellés exacts varient
selon le navigateur, sa version et sa langue ; cette leçon décrit ce que tu cherches plutôt
que le chemin exact des menus.

## Le projet d’entraînement

Une petite caisse de café : deux boutons ajoutent un produit, un total s’affiche, un bouton
envoie la commande à une API. Crée le dossier `comptoir-web` :

```text
comptoir-web/
  package.json      { "type": "module" }
  server.js
  public/
    index.html
    app.js
```

`server.js` sert les deux fichiers de la page et répond à `POST /api/orders` :

```js
// server.js — sert la page et une petite API de commandes
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const publicDir = join(import.meta.dirname, 'public');
const files = {
  '/': { name: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { name: 'app.js', type: 'text/javascript; charset=utf-8' },
};

function sendJson(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');

  if (request.method === 'POST' && pathname === '/api/orders') {
    if (request.headers['content-type'] !== 'application/json') {
      sendJson(response, 415, { error: 'Le corps doit être du JSON (Content-Type: application/json).' });
      return;
    }
    let body = '';
    for await (const chunk of request) body += chunk;
    const order = JSON.parse(body);
    console.log(`Commande reçue : ${order.items.length} article(s), total ${order.total}`);
    sendJson(response, 201, { id: 1, total: order.total });
    return;
  }

  const file = files[pathname];
  if (request.method !== 'GET' || !file) {
    sendJson(response, 404, { error: 'Introuvable' });
    return;
  }
  const content = await readFile(join(publicDir, file.name));
  response.writeHead(200, { 'Content-Type': file.type });
  response.end(content);
});

server.listen(8000, () => console.log('Serveur prêt : http://localhost:8000/'));
```

Le serveur ne sert que les fichiers listés dans `files` : impossible de lui demander un autre
fichier du disque. Il exige un corps JSON pour les commandes. Ce serveur d’entraînement a des
limites volontaires (pas de validation du contenu de la commande) : l’objet de la leçon est
le navigateur.

`public/index.html` :

```html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Le comptoir</title>
    <script type="module" src="app.js"></script>
  </head>
  <body>
    <h1>Le comptoir</h1>
    <div id="products">
      <button type="button" data-id="coffee" data-price="450">Café (4,50 €)</button>
      <button type="button" data-id="tea" data-price="380">Thé vert (3,80 €)</button>
    </div>
    <p>Total : <output id="total">0,00 €</output></p>
    <button type="button" id="order">Commander</button>
    <p id="message" role="status"></p>
  </body>
</html>
```

`public/app.js` (il contient deux bugs) :

```js
const cart = [];
let total = 0;
const totalOutput = document.querySelector('#total');
const message = document.querySelector('#message');

function formatPrice(cents) {
  return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}

document.querySelector('#products').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-price]');
  if (!button) return;
  cart.push(button.dataset.id);
  total += button.dataset.price;
  totalOutput.textContent = formatPrice(total);
});

document.querySelector('#order').addEventListener('click', async () => {
  const response = await fetch('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ items: cart, total }),
  });
  message.textContent = response.ok ? 'Commande envoyée.' : 'La commande a échoué.';
});
```

`fetch` envoie une requête HTTP depuis la page et renvoie une promesse de réponse ;
`response.ok` vaut `true` si le code de statut est entre 200 et 299. Lance `node server.js`
et ouvre `http://localhost:8000/`.

**Les symptômes**, observés dans Chromium : un clic sur « Café » affiche `4,50 €`, juste ;
un clic ensuite sur « Thé vert » affiche `4503,80 €` au lieu de `8,30 €`. Et « Commander »
affiche « La commande a échoué. »

## La console, bien plus que console.log

Garde la console ouverte en permanence pendant le développement : c’est là qu’apparaissent
les erreurs non attrapées. Pour ce projet, un clic sur « Commander » y fait apparaître, dans
Chromium :

```text
Failed to load resource: the server responded with a status of 415 (Unsupported Media Type)
```

Le navigateur signale de lui-même une réponse HTTP en erreur, même si le code ne lève aucune
exception. (Tu verras peut-être aussi un 404 pour `favicon.ico` : le navigateur demande l’icône
du site, que ce serveur ne fournit pas ; c’est sans rapport avec nos bugs.) Premier indice : le problème de commande est lié au **serveur** ou à ce qu’on lui
envoie.

### Les niveaux et les filtres

`console.log`, `console.info`, `console.warn`, `console.error` et `console.debug` écrivent
des messages de **niveaux** différents. La console les distingue par la couleur et une icône,
et permet de **filtrer** par niveau ou par texte. Sur une page bavarde, n’afficher que les
erreurs fait gagner du temps. Attention au filtre de niveaux : dans Chrome, les messages de
`console.debug` font partie du niveau le plus détaillé (« Verbose »), qui n’est pas coché
dans les niveaux affichés par défaut. Si un message n’apparaît pas, vérifie le filtre avant
de conclure que la ligne ne s’exécute pas.

### Des outils plus parlants que console.log

Les mêmes fonctions existent dans Node.js, ce qui permet de voir leur effet dans le terminal
(le navigateur les affiche de façon interactive). Fichier `console-tools.js`, dans le dossier
`comptoir` des leçons précédentes :

```js
const cart = [
  { name: 'Café', quantity: 2, unitPrice: 450 },
  { name: 'Thé vert', quantity: 1, unitPrice: 380 },
];

console.table(cart);

function applyDiscount(total, rate) {
  console.assert(rate >= 0 && rate <= 1, 'taux de remise invalide :', rate);
  return Math.round(total * (1 - rate));
}
console.log(applyDiscount(1280, 0.1));
console.log(applyDiscount(1280, 10));

function addItem(item) {
  console.trace('ajout de', item.name);
}
function onClick() {
  addItem({ name: 'Café' });
}
onClick();

console.group('Commande 42');
console.log('client : Léa');
console.group('Articles');
console.log('Café x2');
console.groupEnd();
console.groupEnd();
console.log('hors groupe');
```

```text
┌─────────┬────────────┬──────────┬───────────┐
│ (index) │ name       │ quantity │ unitPrice │
├─────────┼────────────┼──────────┼───────────┤
│ 0       │ 'Café'     │ 2        │ 450       │
│ 1       │ 'Thé vert' │ 1        │ 380       │
└─────────┴────────────┴──────────┴───────────┘
1152
Assertion failed: taux de remise invalide : 10
-11520
Trace: ajout de Café
    at addItem (file:///home/lea/comptoir/console-tools.js:16:11)
    at onClick (file:///home/lea/comptoir/console-tools.js:19:3)
    at file:///home/lea/comptoir/console-tools.js:21:1
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async node:internal/modules/esm/loader:647:26
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)
Commande 42
  client : Léa
  Articles
    Café x2
hors groupe
```

| Fonction                         | Usage en débogage                                                       |
| -------------------------------- | ----------------------------------------------------------------------- |
| `console.table(tableau)`         | voir un tableau d’objets d’un coup d’œil ; un second argument choisit les colonnes |
| `console.assert(condition, …)`   | n’écrire **que si** la condition est fausse : une vérification qui ne dit rien quand tout va bien |
| `console.trace(…)`               | afficher **qui a appelé** cette fonction, sans arrêter le programme     |
| `console.group()` / `groupEnd()` | indenter les messages d’une même opération                              |
| `console.count(étiquette)`       | compter les passages à un endroit (un écouteur appelé deux fois ?)      |
| `console.error(error)`           | afficher une erreur **avec** sa pile, au niveau erreur                  |

Remarque que `console.assert` ne lève pas d’erreur : `applyDiscount(1280, 10)` a quand même
renvoyé `-11520`. C’est un signal, pas une protection.

:::warning[Un objet affiché est un objet vivant]
Dans la console du navigateur, `console.log(cart)` affiche un aperçu de l’objet, mais quand
tu le **déplies**, tu vois ses propriétés au moment où tu cliques, pas forcément au moment
du `log`. Si le code modifie l’objet entre-temps, l’affichage peut te tromper. Pour figer
l’état : `console.log(JSON.stringify(cart))` ou `console.log(structuredClone(cart))`, ou
mieux, un point d’arrêt.
:::

## Le débogueur : suspendre l’exécution

Ouvre l’onglet **Sources** (Firefox : **Débogueur**). Le panneau de gauche liste les fichiers
chargés par la page : ouvre `app.js`.

### Poser un point d’arrêt

Clique sur le **numéro de la ligne** 14, `total += button.dataset.price;`. Un marqueur
apparaît : c’est un **point d’arrêt** (*breakpoint*). Clique sur « Café » dans la page : le
navigateur **suspend** l’exécution juste **avant** cette ligne. La page est figée et la
ligne est surlignée.

Regarde maintenant les panneaux latéraux :

- **Portée** (*Scope*) : les variables visibles à cet instant, classées par niveau — locales
  (`event`, `button`), du module (`cart`, `total`, `totalOutput`…), globales. On y lit
  `total: 0`.
- **Pile d’appels** (*Call Stack*) : comment on est arrivé ici. Pour un clic, la pile
  commence à l’écouteur ; cliquer sur une ligne de la pile affiche la portée de cette
  fonction-là.
- **Expressions surveillées** (*Watch*) : ajoute `total` et `typeof total`. Elles sont
  réévaluées à chaque pause.

Survoler une variable dans le code affiche aussi sa valeur. Et pendant la pause, la
**console** évalue tes expressions **dans la portée suspendue** : tape `button.dataset`, puis
`typeof button.dataset.price`. Réponse : `'string'`. Voilà l’hypothèse : les attributs
`data-*` sont toujours des chaînes, donc `+=` **concatène**.

### Avancer pas à pas

Les boutons de contrôle, avec leurs raccourcis sous Windows et Linux, les mêmes dans Chrome et
Firefox (sur macOS, il faut parfois ajouter la touche fn, et des équivalents avec Cmd existent ;
le survol de chaque bouton affiche son raccourci) :

| Action                     | Raccourci   | Effet                                                                 |
| -------------------------- | ----------- | --------------------------------------------------------------------- |
| Reprendre                  | F8          | continue jusqu’au prochain point d’arrêt                              |
| Pas à pas principal (*over*) | F10       | exécute la ligne, **sans entrer** dans les fonctions qu’elle appelle  |
| Pas à pas détaillé (*into*) | F11        | **entre** dans la fonction appelée par la ligne                       |
| Pas à pas sortant (*out*)  | Maj+F11     | termine la fonction en cours et s’arrête chez l’appelant              |

Appuie sur F10 : la ligne 14 s’exécute, et la portée montre `total: "0450"`, une chaîne. Le
premier affichage était juste par chance : `formatPrice('0450')` calcule `'0450' / 100`, et
la division convertit la chaîne en nombre. Reprends (F8), clique sur « Thé vert » : pause à
nouveau, `total` vaut `"0450"` ; F10, il devient `"0450380"`. Sur la ligne 15, F11 entre dans
`formatPrice` ; Maj+F11 en ressort.

La cause est démontrée par l’observation, sans un seul `console.log`. Correction :
`total += Number(button.dataset.price);`. Après rechargement, « Café » puis « Thé vert »
affiche `8,30 €`.

### Des points d’arrêt plus précis

- **Point d’arrêt conditionnel** : clic droit sur le numéro de ligne, puis l’option
  d’ajout de condition. La pause n’a lieu que si l’expression est vraie, par exemple
  `button.dataset.id === 'tea'`. Indispensable dans une boucle de mille tours où seul le
  732ᵉ pose problème.
- **Point de journalisation** (*logpoint*, proposé par Chrome et Firefox dans le même menu) :
  affiche une expression dans la console **sans** suspendre et sans modifier le fichier. Un
  `console.log` qu’on n’oublie pas de retirer.
- **Points d’arrêt sur événement** : dans la liste des points d’arrêt sur écouteurs
  d’événements (*Event Listener Breakpoints*), coche par exemple « click » dans la catégorie
  souris. Le navigateur s’arrêtera dans **le premier écouteur de clic** exécuté, quel que
  soit le fichier. Idéal quand tu ne sais pas quel code réagit à un bouton.
- **Pause sur exception** : une case à cocher demande au débogueur de s’arrêter quand une
  exception est levée, en option même si elle est attrapée par un `catch`. Tu te retrouves à
  la ligne exacte, avec toutes les variables : c’est le meilleur moyen de démasquer une
  erreur avalée par un `catch` vide.
- **L’instruction `debugger;`** : écrite dans ton code, elle agit comme un point d’arrêt
  quand les outils de développement sont ouverts, et n’a aucun effet sinon. Pratique pour du
  code chargé dynamiquement ; à retirer avant tout commit, comme un `console.log` de
  débogage.

Chrome et Firefox proposent aussi, dans l’inspecteur d’éléments (Chrome : **Éléments** ;
Firefox : **Inspecteur**), des points d’arrêt sur **modification du DOM** : clic droit sur un
élément, puis l’option d’arrêt lors d’une modification. Utile pour
trouver quel code change un élément.

:::tip[Le débogueur ne remplace pas la méthode]
Un point d’arrêt répond à une question précise : « Que vaut `total` ici ? » Pose-le là où
ton hypothèse prédit quelque chose de vérifiable, pas au hasard. Le pas à pas sur des
centaines de lignes est aussi lent que les `console.log` en série.
:::

## L’onglet Réseau

Reste le second bug : « La commande a échoué. » Le code ne lève aucune exception ; la
console signale un statut 415. Ouvre l’onglet **Réseau** (*Network*), puis clique sur
« Commander ».

### Lire une requête

Chaque ligne est une requête : la page, `app.js`, puis `orders`. Les colonnes principales
sont le **nom**, le **statut** (en rouge s’il s’agit d’une erreur), le **type**,
l’**initiateur** (quel fichier, quelle ligne a déclenché la requête), la **taille** et la
**durée**. Clique sur la ligne `orders` :

- **En-têtes** (*Headers*) : l’URL, la méthode `POST`, le code de statut `415 Unsupported
  Media Type`, puis les en-têtes de réponse et de requête. Dans les en-têtes de requête, on
  lit : `Content-Type: text/plain;charset=UTF-8` ;
- **Charge utile** (Chrome : *Payload*, Firefox : *Requête*) : le corps envoyé,
  `{"items":["coffee","tea"],"total":"0450380"}`. On y retrouve d’ailleurs le premier bug :
  `total` est une chaîne ;
- **Réponse** (*Response*, ou *Preview* pour une version mise en forme) :
  `{"error":"Le corps doit être du JSON (Content-Type: application/json)."}`.

La cause est lisible : `fetch` avec un corps texte envoie `text/plain` par défaut, et le
serveur exige `application/json`. Le corps **ressemble** à du JSON, mais l’en-tête dit autre
chose. Correction :

```js
const response = await fetch('/api/orders', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ items: cart, total }),
});
```

Avec les deux corrections, la commande répond `201`, la page affiche « Commande envoyée. » et
le terminal du serveur affiche :

```text
Commande reçue : 2 article(s), total 830
```

Remarque la démarche : la page disait seulement « échec » ; l’onglet Réseau a montré
**qui** se trompait (le client, pas le serveur) et **en quoi**. Avant de modifier le serveur
parce qu’« il refuse les commandes », regarde ce que le client lui envoie réellement.

| Statut       | Qui regarder en premier                                                     |
| ------------ | --------------------------------------------------------------------------- |
| 4xx          | la requête du client : URL, méthode, en-têtes, corps                        |
| 5xx          | le serveur : son terminal ou ses journaux contiennent l’erreur              |
| `(failed)`, `(blocked)`, `CORS` | le réseau ou la politique du navigateur ; lis la console |
| 200 mais mauvais contenu | la réponse : le serveur renvoie-t-il ce que le client attend ?   |

### Les réglages utiles

- **Filtrer** : le bouton **Fetch/XHR** (Firefox : **XHR**) ne montre que les appels faits par
  le code ; la zone
  de texte filtre par URL.
- **Désactiver le cache** : une case à cocher qui ne s’applique que tant que les outils sont
  ouverts. Sans elle, après une modification de `app.js`, le navigateur peut réutiliser
  l’ancienne version. « J’ai corrigé et rien ne change » : vérifie d’abord le cache.
- **Conserver le journal** (*Preserve log*, Firefox : *Persist Logs*) : garde les requêtes
  après un rechargement ou une navigation, pour voir ce qui part juste avant un changement
  de page, comme l’envoi d’un formulaire.
- **Limiter le débit** (*Throttling*) : simule une connexion lente. Utile pour reproduire ce
  qui dépend de la lenteur (un clic avant la fin d’un chargement) ou vérifier qu’un
  indicateur de chargement s’affiche. Pour une course entre deux réponses (leçon
  précédente), il ralentit toutes les requêtes de la même façon et ne change pas forcément
  leur ordre d’arrivée : un délai ajouté temporairement côté serveur est plus sûr.
- **Rejouer** : un clic droit sur une requête permet de la renvoyer, ou de la copier dans un
  autre format (par exemple sous forme de commande `curl`) pour la tester hors de la page.

:::warning[Ce que montre l’onglet Réseau, d’autres peuvent le voir]
Les en-têtes et les corps affichés contiennent parfois des cookies de session, des jetons ou
des données personnelles. Ne partage pas une capture ou un export de l’onglet Réseau sans
l’avoir relu, et ne colle pas ces valeurs dans une IA.
:::

## Pièges courants

- **Travailler console fermée** : une erreur non attrapée passe inaperçue, la page semble
  « ne rien faire ».
- **Oublier un point d’arrêt actif** : la page se fige au prochain passage. La liste des
  points d’arrêt permet de tous les désactiver d’un clic.
- **Croire qu’un point d’arrêt s’arrête après la ligne** : il suspend **avant** son
  exécution. Avance d’un pas (F10) pour voir l’effet de la ligne.
- **Chercher dans le code serveur un bug de requête** : l’onglet Réseau dit ce qui est
  réellement parti.
- **Recharger sans désactiver le cache** après une modification : tu débogues l’ancienne
  version.
- **Laisser `debugger;` dans le code commité.**

## Exercices

### Exercice 1 — Le bon point d’arrêt

Pour chaque question, indique quel outil du navigateur tu utilises et où : (a) quel code
réagit au clic sur un bouton dans une page que tu ne connais pas ? (b) pourquoi la boucle
qui affiche 500 produits plante-t-elle seulement sur le produit d’identifiant `p-317` ?
(c) une `TypeError` est attrapée quelque part par un `catch` vide ; où est-elle levée ?
(d) le formulaire d’inscription renvoie « erreur » : qui se trompe, le client ou le serveur ?

:::solution
(a) Un point d’arrêt sur événement : coche « click » dans les points d’arrêt sur écouteurs
d’événements, puis clique sur le bouton ; le débogueur s’arrête dans le premier écouteur
exécuté. (b) Un point d’arrêt **conditionnel** dans la boucle, avec la condition
`product.id === 'p-317'` (adaptée au nom de la variable de boucle) ; puis lecture de la
portée et pas à pas. (c) La **pause sur exception**, en incluant les exceptions attrapées :
le débogueur s’arrête à la ligne qui lève l’erreur, même si un `catch` l’avale ensuite.
(d) L’onglet **Réseau** : le statut (4xx : regarder la requête ; 5xx : regarder le
serveur), les en-têtes et la charge utile envoyée, puis la réponse.
:::

### Exercice 2 — Le compteur qui saute

Ajoute ce bouton et ce code au projet. Un clic sur « Ajouter un croissant » ajoute **deux**
croissants. Utilise `console.count` puis la pile d’appels du débogueur pour comprendre
pourquoi, et corrige.

```html
<button type="button" id="croissant">Ajouter un croissant</button>
```

```js
function setupCroissant() {
  document.querySelector('#croissant').addEventListener('click', () => {
    cart.push('croissant');
    total += 120;
    totalOutput.textContent = formatPrice(total);
  });
}

setupCroissant();
setupCroissant();
```

Place ce code dans `app.js`, et le bouton dans `index.html` à côté de « Commander ».

:::solution
En ajoutant `console.count('écouteur croissant');` en première ligne de l’écouteur, un clic
affiche deux messages : `écouteur croissant: 1` puis `écouteur croissant: 2`. L’écouteur
s’exécute donc deux fois par clic : il y a **deux écouteurs**. Un point d’arrêt sur la ligne
`addEventListener` montre, dans la pile d’appels, deux passages par `setupCroissant`,
appelée deux fois en bas du fichier. Avant correction, un premier clic fait passer le
total de `0,00 €` à `2,40 €`. Correction : n’appeler `setupCroissant()` qu’une fois. Le
total augmente alors de `1,20 €` par clic.

Ce bug est fréquent quand une fonction d’initialisation est appelée à chaque affichage d’un
écran : chaque appel ajoute un écouteur sans retirer le précédent.
:::

### Exercice 3 — Lire une requête en échec

Tu observes cette requête dans l’onglet Réseau d’une autre application. Que se passe-t-il,
et que vérifies-tu ensuite ?

```http
POST /api/registrations HTTP/1.1
Content-Type: application/json

{"email":"lea@example.com","password":"…","passwordConfirm":"…"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Le champ « confirmation » est obligatoire."}
```

:::solution
Le statut `400` désigne une requête invalide : c’est la requête du client qu’il faut
regarder. La réponse réclame un champ « confirmation » ; la charge utile contient
`passwordConfirm`. Hypothèse : le client et le serveur ne s’accordent pas sur le nom du
champ. Vérifications : la documentation ou le code de l’API pour le nom attendu, puis le code
du formulaire qui construit le corps (probablement un `name` de champ ou une clé d’objet).
Corrige du côté qui ne respecte pas le contrat de l’API. Remarque : ne copie pas les vraies
valeurs de mot de passe d’une requête dans un signalement ou une IA.
:::

## Récapitulatif

- Console ouverte en permanence ; filtre par niveau, et méfie-toi du filtre qui masque
  `console.debug`.
- `console.table`, `console.assert`, `console.trace`, `console.group`, `console.count` et
  `console.error(error)` sont plus parlants qu’une série de `console.log`.
- Un point d’arrêt suspend **avant** la ligne ; la portée, la pile d’appels et les
  expressions surveillées montrent tout l’état ; la console évalue dans la portée suspendue.
- F10 passe la ligne, F11 entre dans la fonction, Maj+F11 en sort, F8 reprend.
- Points d’arrêt conditionnels, de journalisation, sur événement, sur exception, et
  `debugger;` ciblent précisément le moment intéressant.
- L’onglet Réseau montre statut, en-têtes, charge utile et réponse : il dit qui se trompe,
  du client ou du serveur. Désactive le cache, filtre Fetch/XHR, conserve le journal,
  ralentis le réseau pour reproduire.
