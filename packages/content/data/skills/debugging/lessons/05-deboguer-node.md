---
title: Déboguer un programme Node.js
summary: Brancher l’inspecteur de Node.js sur les outils du navigateur ou l’éditeur, piloter le débogueur en ligne de commande, écrire des journaux utiles sans fuite de secret et ne laisser aucune erreur sans trace.
durationMinutes: 55
sources:
  - title: Documentation Node.js — Debugging Node.js
    url: https://nodejs.org/learn/getting-started/debugging
  - title: Documentation Node.js — Debugger
    url: https://nodejs.org/api/debugger.html
  - title: Documentation Node.js — Command-line options
    url: https://nodejs.org/api/cli.html
  - title: OWASP — Logging Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
---

## Pas de page, pas d’onglet Sources ?

Un script Node.js ou un serveur n’a pas de page web : pas de F12. Pourtant, Node.js embarque
le même moteur que Chrome, et le même **inspecteur** : on peut poser des points d’arrêt,
avancer pas à pas et lire les variables d’un programme Node.js exactement comme dans la
leçon précédente. Node.js propose aussi un débogueur en ligne de commande, pratique sur un
serveur distant ou quand aucune interface graphique n’est disponible.

Ensuite, un serveur tourne des jours sans personne devant : quand il se trompe à 3 heures du
matin, la seule trace sera ce qu’il a écrit dans ses **journaux** (*logs*). Cette leçon
couvre les deux : l’inspecteur pour enquêter maintenant, les journaux pour enquêter après
coup.

Le programme d’entraînement calcule une note moyenne. Il contient un bug. Crée-le sous le
nom `average.js`, dans un dossier dont le `package.json` contient `"type": "module"` :

```js
const reviews = [
  { author: 'Léa', rating: '4' },
  { author: 'Sam', rating: 5 },
  { author: 'Noé', rating: 3 },
];

function averageRating(list) {
  let sum = 0;
  for (const review of list) {
    sum += review.rating;
  }
  return sum / list.length;
}

function formatRating(value) {
  return `${value.toFixed(1)} / 5`;
}

const average = averageRating(reviews);
console.log(`Note moyenne : ${formatRating(average)}`);
```

```bash
node average.js
```

```text
Note moyenne : 151.0 / 5
```

## L’inspecteur : node --inspect

### Démarrer en mode inspection

```bash
node --inspect-brk average.js
```

```text
Debugger listening on ws://127.0.0.1:9229/9ee8352d-0268-48a4-a79f-495def9f92e7
For help, see: https://nodejs.org/learn/getting-started/debugging
```

Le programme démarre, ouvre un point de connexion pour un débogueur sur le port 9229 de ta
propre machine (`127.0.0.1`), et **attend** : l’option `--inspect-brk` suspend l’exécution
avant la première ligne, le temps que tu te connectes. L’identifiant après le port change à
chaque lancement. Deux variantes :

| Option          | Comportement                                                                 |
| --------------- | ---------------------------------------------------------------------------- |
| `--inspect`     | le programme démarre normalement ; tu peux te connecter quand tu veux        |
| `--inspect-brk` | le programme attend, suspendu avant la première ligne                        |

Pour un script court, `--inspect-brk` est indispensable : sans lui, le programme serait
terminé avant que tu aies eu le temps de te connecter. Pour un serveur qui tourne en continu,
`--inspect` suffit : tu te connectes, tu poses tes points d’arrêt, puis tu envoies la requête
qui pose problème.

### Se connecter avec Chrome ou Edge

Dans Chrome, ouvre l’adresse `chrome://inspect` (dans Edge, `edge://inspect`). La page liste
les programmes Node.js en attente sous une rubrique de cibles distantes : clique sur le lien
**inspect** à côté de `average.js`. Une fenêtre d’outils de développement s’ouvre, dédiée à
Node.js, avec les onglets que tu connais : **Sources** pour les points d’arrêt et le pas à
pas, **Console** pour évaluer des expressions dans la portée suspendue. Tout ce que la leçon
précédente a montré s’applique : point d’arrêt sur la ligne 10, F8 pour reprendre, F10 et
F11 pour avancer, portée et pile d’appels, expressions surveillées, points d’arrêt
conditionnels, pause sur exception, instruction `debugger;`.

### Se connecter depuis l’éditeur

La plupart des éditeurs de code savent déboguer Node.js directement : tu poses les points
d’arrêt dans la marge de ton fichier, et l’éditeur lance le programme avec l’inspecteur ou
s’y attache. Dans VS Code, par exemple, un terminal de débogage JavaScript (*JavaScript Debug
Terminal*) attache automatiquement le débogueur à toute commande `node` lancée depuis ce
terminal, y compris `npm test`. Les commandes exactes varient selon l’éditeur et sa version ;
cherche « debug Node.js » dans sa documentation. Le principe reste celui de l’inspecteur.

:::warning[L’inspecteur donne le contrôle total du programme]
Quiconque se connecte à l’inspecteur peut exécuter n’importe quel code avec les droits du
programme : lire des fichiers, des secrets, la base de données. Par défaut, Node.js n’écoute
que sur `127.0.0.1`, inaccessible depuis une autre machine. Ne lance jamais
`--inspect=0.0.0.0` sur une machine exposée, et n’active jamais l’inspecteur sur un serveur
de production.
:::

## Le débogueur en ligne de commande : node inspect

`node inspect` (sans tirets) lance le programme **et** un débogueur texte connecté à lui. Tu
tapes des commandes à l’invite `debug>`. La session ci-dessous a été jouée avec Node.js 24 ;
elle est reproduite telle quelle, découpée en morceaux commentés.

```text
$ node inspect average.js
< Debugger listening on ws://127.0.0.1:9229/a1b56c6a-a8cb-4e96-adf7-2cc2268e9ca6
< For help, see: https://nodejs.org/learn/getting-started/debugging
< 
connecting to 127.0.0.1:9229 ... ok
< Debugger attached.
< 
Break on start in average.js:1
> 1 const reviews = [
  2   { author: 'Léa', rating: '4' },
  3   { author: 'Sam', rating: 5 },
debug> sb(19)
 14 
 15 function formatRating(value) {
 16   return `${value.toFixed(1)} / 5`;
 17 }
 18 
>19 const average = averageRating(reviews);
 20 console.log(`Note moyenne : ${formatRating(average)}`);
 21 
```

Les lignes préfixées par `<` viennent du programme ; les autres, du débogueur. Le programme
est suspendu à la ligne 1 (`>` marque la ligne courante). `sb(19)`, abréviation de
`setBreakpoint(19)`, pose un point d’arrêt à la ligne 19 du fichier courant.

```text
debug> cont
break in average.js:19
 17 }
 18 
>19 const average = averageRating(reviews);
 20 console.log(`Note moyenne : ${formatRating(average)}`);
 21 
debug> step
step in average.js:8
  6 
  7 function averageRating(list) {
> 8   let sum = 0;
  9   for (const review of list) {
 10     sum += review.rating;
debug> next
step in average.js:9
  7 function averageRating(list) {
  8   let sum = 0;
> 9   for (const review of list) {
 10     sum += review.rating;
 11   }
```

`cont` reprend jusqu’au point d’arrêt (`break in`). `step` **entre** dans la fonction appelée
par la ligne 19 : on se retrouve ligne 8, dans `averageRating`. `next` exécute la ligne
courante sans entrer dans d’éventuels appels et s’arrête à la suivante.

```text
debug> sb(10)
  5 ];
  6 
  7 function averageRating(list) {
  8   let sum = 0;
  9   for (const review of list) {
>10     sum += review.rating;
 11   }
 12   return sum / list.length;
 13 }
 14 
 15 function formatRating(value) {
debug> cont
break in average.js:10
  8   let sum = 0;
  9   for (const review of list) {
>10     sum += review.rating;
 11   }
 12   return sum / list.length;
debug> watch('sum')
debug> watch('review.rating')
debug> cont
break in average.js:10
Watchers:
  0: sum = '04'
  1: review.rating = 5

  8   let sum = 0;
  9   for (const review of list) {
>10     sum += review.rating;
 11   }
 12   return sum / list.length;
```

Un point d’arrêt dans la boucle, puis deux **expressions surveillées** : à chaque pause, le
débogueur affiche leur valeur. Au deuxième tour, `sum` vaut `'04'`, entre apostrophes : c’est
une **chaîne**. Le premier tour a ajouté `'4'` à `0`, ce qui a concaténé au lieu
d’additionner.

```text
debug> repl
Press Ctrl+C to leave debug repl
> typeof sum
'string'
> review
{ author: 'Sam', rating: 5 }
> list.map((item) => typeof item.rating)
[ 'string', 'number', 'number' ]
debug> unwatch('sum')
debug> unwatch('review.rating')
debug> clearBreakpoint('average.js', 10)
debug> out
step in average.js:20
 18 
*19 const average = averageRating(reviews);
>20 console.log(`Note moyenne : ${formatRating(average)}`);
 21 
debug> cont
< Note moyenne : 151.0 / 5
< 
< Waiting for the debugger to disconnect...
< 
debug> .exit
```

`repl` ouvre une console qui évalue des expressions **dans la portée suspendue** ; `Ctrl+C`
en sort. La dernière expression confirme la cause : la première note est une chaîne `'4'`, les
autres sont des nombres. On retire les surveillances et le point d’arrêt, puis `out` termine
la fonction en cours et s’arrête chez l’appelant (le `*` marque la ligne qui porte encore un
point d’arrêt). `cont` laisse le programme finir ; `.exit` quitte le débogueur.

Le résultat `151` s’explique : `0 + '4'` donne `'04'`, puis `'045'`, puis `'0453'`, et
`'0453' / 3` convertit la chaîne en nombre : 453 / 3 = 151. La correction doit traiter la
cause : convertir la note à l’entrée des données (`Number(review.rating)`, avec une
vérification que la conversion a réussi), plutôt que de bricoler le calcul.

| Commande                                  | Effet                                                       |
| ----------------------------------------- | ----------------------------------------------------------- |
| `cont`, `c`                               | reprendre jusqu’au prochain point d’arrêt                   |
| `next`, `n`                               | ligne suivante, sans entrer dans les fonctions appelées     |
| `step`, `s`                               | entrer dans la fonction appelée                             |
| `out`, `o`                                | finir la fonction en cours, revenir chez l’appelant         |
| `setBreakpoint(ligne)`, `sb(ligne)`       | point d’arrêt dans le fichier courant                       |
| `setBreakpoint('fichier.js', ligne)`      | point d’arrêt dans un autre fichier                         |
| `clearBreakpoint('fichier.js', ligne)`    | retirer un point d’arrêt                                    |
| `watch('expr')`, `unwatch('expr')`        | surveiller une expression à chaque pause, ou arrêter        |
| `exec expr`                               | évaluer une expression une fois                             |
| `repl`                                    | console interactive dans la portée suspendue (`Ctrl+C` pour sortir) |
| `bt`                                      | afficher la pile d’appels                                   |
| `list(n)`                                 | afficher `n` lignes autour de la ligne courante             |
| `.exit`                                   | quitter                                                     |

### debugger; et la pile d’appels

L’instruction `debugger;` fonctionne aussi avec `node inspect` et `node --inspect` : le
programme s’y arrête quand un débogueur est connecté, et l’ignore sinon. Fichier
`discount.js` :

```js
function applyCoupon(total, coupon) {
  debugger;
  return total - total * coupon.rate;
}

function checkout(cart) {
  const total = cart.items.reduce((sum, item) => sum + item.price, 0);
  return applyCoupon(total, cart.coupon);
}

console.log(checkout({ items: [{ price: 1000 }, { price: 500 }], coupon: { rate: 0.1 } }));
```

Extrait de la session `node inspect discount.js`, après un premier `cont` :

```text
break in discount.js:2
  1 function applyCoupon(total, coupon) {
> 2   debugger;
  3   return total - total * coupon.rate;
  4 }
debug> bt
#0 applyCoupon discount.js:2:2
#1 checkout discount.js:8:9
#2 (anonymous) discount.js:11:12
#3 run node:internal/modules/esm/module_job:561:24
debug> exec total
1500
debug> exec coupon
{ rate: 0.1 }
```

`bt` (*backtrace*) affiche la même pile d’appels qu’un message d’erreur, numérotée depuis la
fonction courante. Le programme affiche ensuite `1350` quand on le laisse finir.

## Des journaux utiles

Les `console.log('ici')`, `console.log('ici 2')` d’une séance de débogage ne sont pas des
journaux : ils n’ont pas de contexte et doivent disparaître du commit. Un **journal** est un
message permanent, écrit exprès pour la personne qui enquêtera plus tard, peut-être toi.

### Ce qu’une ligne de journal doit contenir

- **quand** : l’heure, au format ISO, en UTC ;
- **la gravité** : un **niveau** (`debug`, `info`, `warn`, `error`) ;
- **quoi** : un message court et stable, facile à rechercher (`payment failed`) ;
- **sur quoi** : les identifiants utiles (numéro de commande, d’utilisateur, de requête),
  les durées, les statuts ;
- **pour une erreur** : son nom, son message, sa pile et sa cause.

Un format d’une ligne JSON par événement se lit encore à l’œil et se filtre facilement avec
des outils. Voici un petit module :

```js
// src/logger.js — une ligne JSON par événement, filtrée par niveau
const levels = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel = levels[process.env.LOG_LEVEL] ?? levels.info;

export function serializeError(error) {
  if (!(error instanceof Error)) return { value: String(error) };
  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
    ...(error.cause !== undefined && { cause: serializeError(error.cause) }),
  };
}

export function log(level, message, fields = {}) {
  if (levels[level] < minLevel) return;
  // Les champs fixes en dernier : un champ « message » ne peut pas les écraser
  const entry = { ...fields, time: new Date().toISOString(), level, message };
  const line = JSON.stringify(entry);
  if (level === 'warn' || level === 'error') console.error(line);
  else console.log(line);
}
```

Pourquoi `serializeError` ? Parce que les propriétés d’une erreur ne sont pas
**énumérables** : `JSON.stringify(new Error('carte refusée'))` donne `{}`. Une erreur
journalisée telle quelle dans du JSON disparaît. La fonction copie explicitement le nom, le
message, la pile et la cause, et accepte aussi une valeur qui n’est pas une `Error`.

Utilisation, dans `checkout.js` :

```js
import { log, serializeError } from './src/logger.js';

function chargeCard(order) {
  if (order.total > 10000) throw new Error('plafond de paiement dépassé');
  return { transactionId: 'tr-981' };
}

function checkout(order) {
  log('info', 'checkout started', { orderId: order.id, total: order.total });
  log('debug', 'order items', { orderId: order.id, items: order.items });
  try {
    const { transactionId } = chargeCard(order);
    log('info', 'payment accepted', { orderId: order.id, transactionId });
  } catch (error) {
    log('error', 'payment failed', { orderId: order.id, error: serializeError(error) });
  }
}

checkout({ id: 41, total: 2350, items: ['coffee', 'tea'] });
checkout({ id: 42, total: 12500, items: ['espresso-machine'] });
```

```bash
node checkout.js
```

```text
{"orderId":41,"total":2350,"time":"2026-12-06T08:36:04.302Z","level":"info","message":"checkout started"}
{"orderId":41,"transactionId":"tr-981","time":"2026-12-06T08:36:04.309Z","level":"info","message":"payment accepted"}
{"orderId":42,"total":12500,"time":"2026-12-06T08:36:04.309Z","level":"info","message":"checkout started"}
{"orderId":42,"error":{"name":"Error","message":"plafond de paiement dépassé","stack":"Error: plafond de paiement dépassé\n    at chargeCard (file:///home/lea/comptoir/checkout.js:4:34)\n    at checkout (file:///home/lea/comptoir/checkout.js:12:31)\n    at file:///home/lea/comptoir/checkout.js:20:1\n    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)\n    at async node:internal/modules/esm/loader:647:26\n    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)"},"time":"2026-12-06T08:36:04.309Z","level":"error","message":"payment failed"}
```

Les heures dépendent du moment de l’exécution. Les lignes `debug` n’apparaissent pas : le
niveau par défaut est `info`. Pour une séance d’enquête, on les active sans toucher au code :

```bash
LOG_LEVEL=debug node checkout.js
```

Les lignes `order items` s’ajoutent alors aux autres. C’est l’intérêt des niveaux : les
détails restent dans le code, éteints, prêts à être rallumés. Le message d’erreur part sur la
sortie d’erreur (`console.error`), les autres sur la sortie standard : `2> erreurs.log` les
sépare.

### Ce qu’un journal ne doit jamais contenir

Un journal est copié, archivé, envoyé à des outils, lu par d’autres personnes. N’y écris
jamais :

- de **secret** : mot de passe (même erroné : c’est souvent le bon avec une faute de frappe),
  clé d’API, jeton, cookie de session, en-tête `Authorization`, chaîne de connexion à la base
  avec son mot de passe ;
- d’objet **entier** qui pourrait en contenir : `console.log(process.env)`,
  `console.log(config)`, `console.log(req.headers)`, l’utilisateur complet avec son empreinte
  de mot de passe ;
- de **donnée personnelle** inutile à l’enquête : préfère l’identifiant `userId: 17` à
  l’adresse électronique ou au nom ; jamais de numéro de carte bancaire.

Dans l’exemple, on journalise `orderId` et `items`, jamais les coordonnées du client ni les
données de carte. Choisir explicitement chaque champ, plutôt que de journaliser un objet
entier, est la meilleure protection.

### NODE_DEBUG : les journaux internes de Node.js

Certains modules de Node.js écrivent des informations de diagnostic quand la variable
d’environnement `NODE_DEBUG` contient leur nom. Pour voir ce que fait `fetch` :

```js
// client.js — un serveur local qui répond 404, interrogé avec fetch
import { createServer } from 'node:http';

const server = createServer((req, res) => {
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end('{"error":"introuvable"}');
});

server.listen(3456, async () => {
  const response = await fetch('http://localhost:3456/api/products/7');
  console.log(response.status, await response.json());
  server.close();
});
```

```bash
NODE_DEBUG=fetch node client.js
```

```text
FETCH 1354: connecting to localhost:3456:3456 using http:undefined
FETCH 1354: connected to localhost:3456:3456 using http:h1
FETCH 1354: sending request to GET http://localhost:3456/api/products/7
FETCH 1354: received response to GET http://localhost:3456/api/products/7 - HTTP 404
FETCH 1354: trailers received from GET http://localhost:3456/api/products/7
404 { error: 'introuvable' }
```

`1354` est le numéro du processus, il change à chaque exécution. La dernière ligne vient
du `console.log` du programme. On voit la connexion, la requête et la réponse sans avoir modifié le code.
D’autres sections existent, comme `http` ou `net`. Avec `NODE_DEBUG=http`, Node.js affiche
lui-même un avertissement : cette section peut écrire dans le journal des données
sensibles (mots de passe, jetons, en-têtes d’authentification). C’est un outil d’enquête
local, pas un réglage de production.

## Ne laisser aucune erreur sans trace

Une erreur non attrapée, synchrone (`uncaughtException`) ou dans une promesse
(`unhandledRejection`), arrête Node.js avec un message sur la sortie d’erreur. Sur un serveur
dont les journaux sont en JSON, on veut que ce dernier message ait le même format, avec la
pile. Les événements `process.on(…)` le permettent (`newsletter.js`) :

```js
import { log, serializeError } from './src/logger.js';

process.on('unhandledRejection', (reason) => {
  log('error', 'unhandled rejection', { error: serializeError(reason) });
  process.exit(1); // état inconnu : on arrête, le superviseur relancera le service
});

process.on('uncaughtException', (error) => {
  log('error', 'uncaught exception', { error: serializeError(error) });
  process.exit(1);
});

async function sendNewsletter() {
  throw new Error('serveur SMTP injoignable');
}

sendNewsletter(); // oubli : ni await, ni catch
setTimeout(() => console.log('ne s’affiche pas'), 100);
```

```text
{"error":{"name":"Error","message":"serveur SMTP injoignable","stack":"Error: serveur SMTP injoignable\n    at sendNewsletter (file:///home/lea/comptoir/newsletter.js:14:9)\n    at file:///home/lea/comptoir/newsletter.js:17:1\n    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)\n    at async node:internal/modules/esm/loader:647:26\n    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:101:5)"},"time":"2026-12-06T08:36:08.804Z","level":"error","message":"unhandled rejection"}
```

Le code de sortie est 1. Le point crucial est le `process.exit(1)`. **Écouter l’événement
supprime le comportement par défaut** : sans cette ligne, Node.js considère que tu as géré le
problème et le programme **continue**. Essaie : retire les deux `process.exit(1)`, et la
ligne « ne s’affiche pas » s’affiche. Après une erreur imprévue, l’état du programme est
inconnu (une connexion à moitié ouverte, une donnée à moitié écrite) : la documentation de
Node.js déconseille de reprendre le fonctionnement normal. On journalise, on arrête, et un
superviseur (Docker, systemd, un hébergeur) relance un processus propre.

Ces gestionnaires sont un **filet de sécurité** pour garder une trace, pas une façon de
gérer les erreurs : chaque erreur prévisible doit être traitée là où on sait quoi en faire.

## Pièges courants

- **`--inspect` sur un script court** : il se termine avant la connexion. Utilise
  `--inspect-brk`.
- **Ouvrir l’inspecteur au réseau** (`--inspect=0.0.0.0`) ou en production : c’est offrir
  l’exécution de code à distance.
- **Laisser des `console.log('ici')` dans le commit** au lieu de vrais journaux avec niveau
  et contexte.
- **`JSON.stringify(error)`** : donne `{}`. Copie nom, message, pile et cause.
- **Journaliser un objet entier** (`req.headers`, `config`, `process.env`, un utilisateur) :
  fuite de secrets et de données personnelles.
- **Écouter `unhandledRejection` sans arrêter le processus** : l’erreur est journalisée,
  puis oubliée, et le programme continue dans un état incertain.

## Exercices

### Exercice 1 — Une session à prévoir

Avec le fichier `average.js` de la leçon, tu lances `node inspect average.js`, puis tu
tapes `sb(12)`, `cont`, `exec sum`, `exec list.length`, `exec sum / list.length` et
`exec Number(sum)`. Prévois ce que chaque `exec` affiche, puis vérifie.

:::solution
La ligne 12 est `return sum / list.length;` : le point d’arrêt suspend le programme après la
boucle, **avant** le calcul.

```text
debug> exec sum
'0453'
debug> exec list.length
3
debug> exec sum / list.length
151
debug> exec Number(sum)
453
```

`'0453'` est entre apostrophes : c’est une chaîne, construite par concaténation. La
division la convertit en nombre (453), d’où 151. La première réponse suffit à montrer la
cause, avant même la division : un point d’arrêt bien placé, juste après la boucle, et une
seule expression évaluée.
:::

### Exercice 2 — Revue de journaux

Un collègue a écrit ces lignes dans un serveur. Pour chacune, dis ce qui ne va pas et
propose une réécriture avec le module `src/logger.js` de la leçon.

```js norun
console.log('ici');
console.log('Connexion de', user);
console.log('Erreur :', JSON.stringify(error));
console.log('Config chargée', config); // config contient databaseUrl et sessionSecret
console.log('Paiement refusé pour', card.number);
```

:::solution
1. `console.log('ici')` : aucun contexte, reste de débogage. À supprimer, ou à remplacer par
   un vrai événement : `log('debug', 'cart loaded', { cartId: cart.id, items: cart.items.length })`.
2. `user` entier : adresse électronique, peut-être empreinte du mot de passe. Réécriture :
   `log('info', 'user logged in', { userId: user.id })`.
3. `JSON.stringify(error)` donne `{}` et le message part sur la sortie standard. Réécriture :
   `log('error', 'payment failed', { orderId: order.id, error: serializeError(error) })`.
4. `config` contient des secrets. Journaliser seulement ce qui est utile et sans danger :
   `log('info', 'config loaded', { port: config.port, logLevel: process.env.LOG_LEVEL ?? 'info' })`.
5. Un numéro de carte ne doit jamais apparaître dans un journal. Réécriture :
   `log('warn', 'payment declined', { orderId: order.id, reason: result.reason })`.

Les noms de variables (`cart`, `order`, `result`) dépendent du code réel ; l’essentiel est de
choisir chaque champ et d’utiliser un niveau.
:::

### Exercice 3 — Le filet qui ne retient rien

Ce serveur « ne plante plus jamais » depuis qu’un collègue a ajouté ces lignes. Explique
pourquoi c’est un problème et corrige-les.

```js
process.on('uncaughtException', () => {});
process.on('unhandledRejection', () => {});
```

:::solution
Les deux écouteurs vides suppriment le comportement par défaut **et** n’écrivent rien : les
erreurs imprévues deviennent invisibles, et le processus continue dans un état peut-être
incohérent (requête jamais répondue, donnée à moitié écrite). C’est l’équivalent, pour tout
le programme, d’un `catch` vide. Correction : journaliser l’erreur complète puis arrêter.

```js
process.on('uncaughtException', (error) => {
  log('error', 'uncaught exception', { error: serializeError(error) });
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  log('error', 'unhandled rejection', { error: serializeError(reason) });
  process.exit(1);
});
```

Puis chercher, grâce à ces journaux, chaque erreur qui y apparaît, et la traiter là où elle se
produit.
:::

## Récapitulatif

- `node --inspect` ouvre l’inspecteur sur `127.0.0.1:9229` ; `--inspect-brk` suspend avant
  la première ligne. On s’y connecte avec `chrome://inspect` ou depuis l’éditeur, avec les
  mêmes outils que dans le navigateur.
- Jamais d’inspecteur exposé au réseau ni en production.
- `node inspect` : `cont`, `next`, `step`, `out`, `sb(ligne)`, `watch`, `repl`, `exec`, `bt`.
- `debugger;` suspend le programme quand un débogueur est connecté.
- Un journal utile a une heure, un niveau, un message stable, des identifiants et, pour une
  erreur, nom, message, pile et cause. `JSON.stringify(error)` donne `{}`.
- Les niveaux (`LOG_LEVEL=debug`) rallument les détails sans modifier le code.
- Jamais de secret ni de donnée personnelle inutile dans un journal : choisis chaque champ.
- `NODE_DEBUG=fetch` (ou `http`, `net`) affiche les journaux internes de Node.js, en local.
- `process.on('unhandledRejection')` et `'uncaughtException'` : journaliser puis arrêter, car
  écouter l’événement supprime l’arrêt par défaut.
