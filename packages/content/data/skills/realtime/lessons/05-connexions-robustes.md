---
title: Des connexions qui tiennent
summary: Détecter les connexions mortes avec ping et pong, se reconnecter avec un délai exponentiel et de la gigue, refuser les messages invalides, gérer la contre-pression et tester avec node:test.
durationMinutes: 70
sources:
  - title: IETF — RFC 6455 (ping, pong, codes de fermeture)
    url: https://www.rfc-editor.org/rfc/rfc6455.html
  - title: MDN — WebSocket.bufferedAmount
    url: https://developer.mozilla.org/fr/docs/Web/API/WebSocket/bufferedAmount
  - title: OWASP — WebSocket Security Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html
---

## En démonstration, tout marche

La discussion de la leçon 4 fonctionne quand tout va bien. Dans la vraie vie, un téléphone
passe du Wi-Fi à la 4G, un portable se met en veille, un proxy coupe une connexion
inactive, le serveur redémarre pour une mise à jour, quelqu’un envoie un message mal formé,
ou un client lent n’arrive plus à suivre. Cette leçon rend la discussion robuste face à ces
cinq situations, puis la teste automatiquement.

Le projet est réorganisé pour pouvoir être testé, comme dans le cours sur Express :

```text
quartier/
  package.json
  public/
    index.html             la page de la leçon 4
    chat.js                le client, avec reconnexion
  src/
    messages.js            validation des messages reçus
    chat.js                attachChat(server) : toute la partie WebSocket
    server.js              démarre Express et la discussion
  test/
    chat.test.js
```

`package.json` contient les scripts `"start": "node src/server.js"` et
`"test": "node --test"`, et les dépendances `express` et `ws` installées à la leçon 4.

## Une connexion peut mourir en silence

Quand un onglet se ferme, le navigateur envoie une trame `close` : le serveur est prévenu
tout de suite. Mais si le câble est débranché, si le téléphone perd le réseau ou si un
équipement intermédiaire oublie la connexion, **personne n’envoie rien**. TCP ne s’en rend
compte que lorsqu’on essaie d’écrire, et parfois très tard. Pendant ce temps, le serveur
garde une connexion « fantôme » dans `wss.clients`, et le client croit être connecté alors
que plus aucun message ne lui parvient.

Pour le savoir, il faut **vérifier activement** que l’autre côté répond.

### Le battement de cœur : ping et pong

La RFC 6455 prévoit deux trames de contrôle pour cela : quand un côté reçoit un `ping`, il
**doit** répondre par un `pong`. Les navigateurs le font automatiquement, sans que ton code
intervienne. Côté serveur, le principe est simple :

1. à intervalle régulier, marquer chaque connexion comme « pas encore confirmée » et lui
   envoyer un `ping` ;
2. à la réception d’un `pong`, la marquer « vivante » ;
3. à l’intervalle suivant, toute connexion encore « pas confirmée » est morte :
   `ws.terminate()`.

```js norun
// Extrait de src/chat.js
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  // …
});

// Battement de cœur : un ping par intervalle, coupure si le pong précédent n’est pas venu
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, heartbeatMs);

server.on('close', () => clearInterval(heartbeat));
```

- **`terminate()`** détruit immédiatement la connexion, alors que `close()` enverrait une
  trame `close` et attendrait une réponse qui ne viendra jamais.
- **30 secondes** est la valeur par défaut choisie dans notre code (c’est aussi celle de
  l’exemple de la documentation de `ws`). Une connexion morte est donc détectée en 30 à
  60 secondes. Ces pings réguliers ont un second effet : ils font passer des octets, ce qui
  évite les coupures d’inactivité des proxys, comme les commentaires de maintien de SSE.
- **`clearInterval`** à la fermeture du serveur : sans lui, le minuteur garderait le
  processus en vie (et les tests ne se termineraient jamais).

Pour vérifier, ce script crée un client qui ne répond pas aux pings. Le client du paquet `ws`
a pour cela une option `autoPong: false`, que n’a évidemment pas le navigateur :

```js
// zombie.js — un client qui ne répond plus aux pings est-il bien détecté ?
import http from 'node:http';
import { once } from 'node:events';
import WebSocket from 'ws'; // le client de ws permet de désactiver les pongs automatiques
import { attachChat } from './src/chat.js';

const server = http.createServer();
const wss = attachChat(server, { heartbeatMs: 1000 }); // une seconde, pour l’essai
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `ws://127.0.0.1:${server.address().port}/ws/chat`;

const start = Date.now();
const zombie = new WebSocket(url, { autoPong: false }); // simule un client injoignable
const healthy = new WebSocket(url); // répond normalement aux pings

zombie.on('ping', () => console.log(`${Date.now() - start} ms : le zombie reçoit un ping`));
zombie.on('close', (code) => console.log(`${Date.now() - start} ms : zombie coupé, code ${code}`));

setTimeout(() => {
  console.log(`Clients encore connectés : ${wss.clients.size}`);
  healthy.close();
  server.close();
}, 3500);
```

```text
997 ms : le zombie reçoit un ping
1999 ms : zombie coupé, code 1006
Clients encore connectés : 1
```

Le zombie reçoit le premier ping sans répondre ; au tour suivant, il est coupé (code `1006`,
sans trame `close`). Le client normal reste connecté.

### Et côté navigateur ?

L’API `WebSocket` du navigateur **ne permet pas d’envoyer de ping** : elle répond aux pings du
serveur, c’est tout. Si le serveur disparaît sans prévenir, le navigateur peut donc rester
longtemps à l’état `OPEN`. Quand l’application doit le savoir vite, on ajoute un battement de
cœur **applicatif** : le serveur envoie un message ordinaire (par exemple
`{"type":"heartbeat"}`) à intervalle fixe, et le client, s’il n’a rien reçu depuis un peu plus
longtemps que cet intervalle, considère la connexion comme perdue et se reconnecte. Pour une
discussion de quartier, le ping du serveur suffit.

## Se reconnecter sans tout casser

Contrairement à `EventSource`, `WebSocket` **ne se reconnecte jamais tout seul**. Il faut le
programmer, et la manière compte.

### Pourquoi pas tout de suite ?

Imagine 2 000 voisins connectés, et le serveur qui redémarre. Si chaque client se reconnecte
**immédiatement**, puis réessaie aussitôt en cas d’échec :

- pendant le redémarrage, chaque navigateur enchaîne les tentatives à toute vitesse, ce qui
  consomme batterie et réseau pour rien ;
- au retour du serveur, 2 000 poignées de main arrivent **dans la même fraction de
  seconde**. Le serveur, à peine démarré, est submergé, et peut retomber.

Deux techniques règlent le problème :

- le **délai exponentiel** (*exponential backoff*) : attendre de plus en plus longtemps après
  chaque échec (0,5 s, 1 s, 2 s, 4 s…), avec un plafond ;
- la **gigue** (*jitter*) : tirer le délai au hasard, pour que les clients ne reviennent pas
  tous au même instant. La variante la plus simple, dite « gigue complète », tire un délai
  entre 0 et le plafond du moment.

```js
// Délai avant la tentative n° failures + 1 : exponentiel, plafonné, avec gigue
function reconnectDelay(failures, { base = 500, max = 30_000, random = Math.random } = {}) {
  const ceiling = Math.min(max, base * 2 ** failures); // 500, 1000, 2000… jusqu’à 30 000
  return Math.round(random() * ceiling); // gigue « complète » : entre 0 et le plafond
}

// Les plafonds, en remplaçant le hasard par 1
for (let failures = 0; failures <= 7; failures += 1) {
  console.log(`échecs : ${failures}, plafond : ${reconnectDelay(failures, { random: () => 1 })} ms`);
}

// Trois clients après la même panne : des délais différents
const delays = [1, 2, 3].map(() => reconnectDelay(3));
console.log(delays.every((delay) => delay >= 0 && delay <= 4000)); // toujours entre 0 et 4 s
```

```text
échecs : 0, plafond : 500 ms
échecs : 1, plafond : 1000 ms
échecs : 2, plafond : 2000 ms
échecs : 3, plafond : 4000 ms
échecs : 4, plafond : 8000 ms
échecs : 5, plafond : 16000 ms
échecs : 6, plafond : 30000 ms
échecs : 7, plafond : 30000 ms
true
```

Le paramètre `random` permet de remplacer le hasard par une valeur fixe : c’est ce qui rend
la fonction testable. Les valeurs `500` et `30 000` sont des choix raisonnables, pas une
norme : un plafond bas rend l’application plus réactive, un plafond haut ménage le serveur.

### Le client complet

```js
// public/chat.js — client WebSocket avec reconnexion automatique
const status = document.querySelector('#status');
const list = document.querySelector('#messages');
const form = document.querySelector('#chat-form');

const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
const url = `${protocol}//${location.host}/ws/chat`;

const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 30_000;
let attempt = 0; // nombre d’échecs depuis la dernière connexion réussie
let socket;

// Délai exponentiel plafonné, avec gigue « complète » : tirage entre 0 et le plafond
function reconnectDelay(failures) {
  const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** failures);
  return Math.round(Math.random() * ceiling);
}

function show(text, className) {
  const item = document.createElement('li');
  item.textContent = text;
  if (className) {
    item.className = className;
  }
  list.append(item);
}

function connect() {
  socket = new WebSocket(url);

  socket.addEventListener('open', () => {
    attempt = 0;
    status.textContent = 'connecté';
  });

  socket.addEventListener('message', (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      console.warn('Message du serveur illisible, ignoré');
      return;
    }
    if (message.type === 'chat') {
      show(`${message.author} : ${message.text}`);
    } else if (message.type === 'error') {
      show(`Erreur : ${message.error}`, 'error');
    }
  });

  // 'close' suit toujours 'error' : c’est le seul endroit où l’on planifie la reconnexion
  socket.addEventListener('close', (event) => {
    const delay = reconnectDelay(attempt);
    attempt += 1;
    status.textContent = `déconnecté (code ${event.code}), nouvel essai dans ${(delay / 1000).toFixed(1)} s`;
    console.log(`fermeture ${event.code}, essai n° ${attempt} dans ${delay} ms`);
    setTimeout(connect, delay);
  });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (socket.readyState !== WebSocket.OPEN) {
    status.textContent = 'pas de connexion : message non envoyé';
    return;
  }
  const data = new FormData(form);
  socket.send(JSON.stringify({ type: 'chat', author: data.get('author'), text: data.get('text') }));
  form.elements.text.value = '';
});

connect();
```

Les messages ont maintenant un champ `type` (`chat`, `error`), que le serveur exige. Essai
avec Chromium : la page est connectée, puis le serveur est arrêté et relancé environ
9 secondes plus tard. La console du navigateur affiche (les délais sont tirés au hasard et
changent à chaque essai) :

```text
fermeture 1006, essai n° 1 dans 135 ms
WebSocket connection to 'ws://localhost:3000/ws/chat' failed: Error in connection establishment: net::ERR_CONNECTION_REFUSED
fermeture 1006, essai n° 2 dans 656 ms
WebSocket connection to 'ws://localhost:3000/ws/chat' failed: Error in connection establishment: net::ERR_CONNECTION_REFUSED
fermeture 1006, essai n° 3 dans 191 ms
WebSocket connection to 'ws://localhost:3000/ws/chat' failed: Error in connection establishment: net::ERR_CONNECTION_REFUSED
fermeture 1006, essai n° 4 dans 2418 ms
WebSocket connection to 'ws://localhost:3000/ws/chat' failed: Error in connection establishment: net::ERR_CONNECTION_REFUSED
fermeture 1006, essai n° 5 dans 3075 ms
WebSocket connection to 'ws://localhost:3000/ws/chat' failed: Error in connection establishment: net::ERR_CONNECTION_REFUSED
fermeture 1006, essai n° 6 dans 13872 ms
```

Les délais grandissent, mais pas régulièrement : c’est la gigue. Le serveur était revenu
pendant la dernière attente de presque 14 secondes, et le client ne s’en est aperçu qu’à la
fin de celle-ci : c’est le prix du plafond. Quand la tentative réussit, `open` remet
`attempt` à zéro.

Trois détails importants :

- la reconnexion est planifiée dans **`close` seulement**. Un échec déclenche `error` **puis**
  `close` : planifier dans les deux ouvrirait deux connexions à chaque panne ;
- `attempt` est remis à zéro **à l’ouverture**. Si le serveur accepte la connexion puis la
  ferme aussitôt (par exemple parce qu’il refuse le client), le délai repart du minimum à
  chaque fois. Dans ce cas, il vaut mieux ne remettre le compteur à zéro qu’après quelques
  secondes de connexion stable, ou ne pas se reconnecter du tout après certains codes ;
- un client qui se reconnecte a **manqué des messages**. WebSocket n’a pas l’équivalent de
  `Last-Event-ID` : c’est au protocole de l’application de prévoir une resynchronisation
  (exercice 3).

## Les messages invalides

### Ne jamais faire confiance au contenu

Un message WebSocket est une **entrée non fiable**, exactement comme un corps de requête : il
peut venir de ta page, d’un script, d’un outil de test ou d’un attaquant. Il faut donc :

1. protéger `JSON.parse` avec `try…catch` ;
2. vérifier la **forme** : un objet (ni `null`, ni un tableau), avec un `type` connu ;
3. vérifier **chaque champ** : type, longueur, valeur ;
4. construire un **nouvel objet** avec les seuls champs attendus, plutôt que de rediffuser
   l’objet reçu (qui pourrait contenir des champs en plus).

```js
// Lit et valide un message reçu d’un client
const MAX_TEXT_LENGTH = 500;

function parseClientMessage(raw) {
  let message;
  try {
    message = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Message illisible : JSON attendu' };
  }
  if (typeof message !== 'object' || message === null || Array.isArray(message)) {
    return { ok: false, error: 'Message illisible : objet attendu' };
  }
  if (message.type !== 'chat') {
    return { ok: false, error: 'Type de message inconnu' };
  }
  if (typeof message.author !== 'string' || typeof message.text !== 'string') {
    return { ok: false, error: 'Les champs author et text sont obligatoires' };
  }
  const author = message.author.trim();
  const text = message.text.trim();
  if (author === '' || author.length > 30) {
    return { ok: false, error: 'Le pseudonyme doit contenir entre 1 et 30 caractères' };
  }
  if (text === '' || text.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `Le message doit contenir entre 1 et ${MAX_TEXT_LENGTH} caractères` };
  }
  return { ok: true, value: { type: 'chat', author, text } };
}

console.log(parseClientMessage('coucou'));
console.log(parseClientMessage('null'));
console.log(parseClientMessage('{"type":"admin","text":"x"}'));
console.log(parseClientMessage('{"type":"chat","author":"Ada","text":42}'));
console.log(parseClientMessage('{"type":"chat","author":"Ada","text":"   "}'));
console.log(parseClientMessage('{"type":"chat","author":" Ada ","text":"Bonjour","admin":true}'));
```

```text
{ ok: false, error: 'Message illisible : JSON attendu' }
{ ok: false, error: 'Message illisible : objet attendu' }
{ ok: false, error: 'Type de message inconnu' }
{ ok: false, error: 'Les champs author et text sont obligatoires' }
{
  ok: false,
  error: 'Le message doit contenir entre 1 et 500 caractères'
}
{ ok: true, value: { type: 'chat', author: 'Ada', text: 'Bonjour' } }
```

`'null'` est du JSON valide ! Sans le test `message === null`, la ligne suivante lirait
`null.type` et lèverait une `TypeError`. Le dernier cas montre l’intérêt de reconstruire
l’objet : le champ `admin` disparaît. La fonction ne lève jamais d’exception, elle renvoie un
résultat : le code qui l’appelle décide quoi faire. Dans le projet, ce code est le module
`src/messages.js`, avec `export` devant `MAX_TEXT_LENGTH` et `parseClientMessage`.

### Limiter la taille : `maxPayload`

Valider le texte après coup ne suffit pas : pour le valider, il faut d’abord l’avoir reçu en
entier, en mémoire. Par défaut, `ws` accepte des messages jusqu’à **100 Mio** (l’option
`maxPayload` vaut `104857600` octets). Quelques clients malveillants qui envoient chacun un
message de 100 Mio peuvent épuiser la mémoire du serveur. Fixe une limite adaptée à ton
application : un message de 500 caractères, même plein d’accents ou d’émojis, pèse au plus
quelques kilo-octets avec son enveloppe JSON. 16 Kio laissent une marge confortable :

```js norun
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
```

Au-delà, `ws` refuse le message, émet une erreur `Max payload size exceeded` sur la
connexion (d’où l’importance de l’écouteur `error`) et la ferme avec le code `1009`
(*message trop gros*). Le test plus bas le vérifie.

### Le binaire

Notre protocole est textuel. `ws` indique si un message était binaire avec son second
argument `isBinary` ; on refuse alors avec le code `1003` (*type de données refusé*).

### Répondre ou couper ?

Pour une erreur de bonne foi (message vide, texte trop long), on **répond** par un message
`{"type":"error"}` et on garde la connexion : l’utilisateur peut corriger. Pour un abus
(message énorme, binaire inattendu, erreurs à répétition), on **ferme** : `1009`, `1003`, ou
`1008` (violation de règle) avec une raison courte.

## La contre-pression

`socket.send()` ne bloque pas : il place les données dans un tampon que le navigateur vide au
rythme du réseau. La propriété **`bufferedAmount`** donne le nombre d’octets encore en
attente. Essai avec Chromium : vingt envois de 1 Mio d’affilée vers un serveur local.

```text
après 5 envois : 5242880
après 10 envois : 10485760
après 15 envois : 15728640
après 20 envois : 20971520
50 ms plus tard : 20840520
1 s plus tard : 0
```

Les envois sont instantanés, mais 20 Mio attendent dans le tampon ; il faut près d’une
seconde, même en local, pour les vider. Sur une connexion mobile, ce serait bien plus long, et
le tampon grossirait sans limite si le code continuait à envoyer. Avant d’envoyer beaucoup de
données (un fichier découpé en morceaux, des positions de souris à haute fréquence), vérifie
`bufferedAmount` et attends qu’il redescende sous un seuil. MDN précise aussi qu’il ne revient
pas à zéro quand la connexion est fermée.

Côté serveur, la même propriété existe sur chaque connexion `ws`. Un voisin sur un réseau
très lent ne doit pas faire grossir indéfiniment la mémoire du serveur à chaque diffusion :
au-delà d’un seuil, on le coupe. Il se reconnectera et récupérera l’essentiel.

```js norun
// Extrait de src/chat.js
function broadcast(message) {
  const frame = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    if (client.bufferedAmount > MAX_BUFFERED_BYTES) {
      console.warn('Client trop lent : connexion coupée');
      client.terminate();
      continue;
    }
    client.send(frame);
  }
}
```

C’est le pendant de `res.writableLength` pour les flux SSE (leçon 2).

## Le serveur complet

```js
// src/messages.js — lit et valide un message reçu d’un client
export const MAX_TEXT_LENGTH = 500;

export function parseClientMessage(raw) {
  // … le corps de la fonction présentée plus haut, inchangé …
}
```

```js
// src/chat.js — la discussion en WebSocket, attachée à un serveur HTTP existant
import { WebSocketServer, WebSocket } from 'ws';
import { parseClientMessage } from './messages.js';

const MAX_PAYLOAD_BYTES = 16 * 1024; // un message de 500 caractères tient largement
const MAX_BUFFERED_BYTES = 1024 * 1024; // au-delà, le client ne suit plus

export function attachChat(server, { heartbeatMs = 30_000 } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });

  server.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== '/ws/chat') {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  function broadcast(message) {
    const frame = JSON.stringify(message);
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (client.bufferedAmount > MAX_BUFFERED_BYTES) {
        console.warn('Client trop lent : connexion coupée');
        client.terminate();
        continue;
      }
      client.send(frame);
    }
  }

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('error', (error) => {
      console.error('Erreur WebSocket :', error.message);
    });

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        ws.close(1003, 'Messages texte uniquement');
        return;
      }
      const result = parseClientMessage(data.toString());
      if (!result.ok) {
        ws.send(JSON.stringify({ type: 'error', error: result.error }));
        return;
      }
      broadcast({ ...result.value, at: new Date().toISOString() });
    });
  });

  // Battement de cœur : un ping par intervalle, coupure si le pong précédent n’est pas venu
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, heartbeatMs);

  server.on('close', () => clearInterval(heartbeat));
  return wss;
}
```

```js
// src/server.js — démarre Express et la discussion sur le même port
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { attachChat } from './chat.js';

const app = express();
app.use(express.static(path.join(import.meta.dirname, '..', 'public')));

const server = http.createServer(app);
attachChat(server);

server.listen(3000, () => console.log('Discussion du quartier sur http://localhost:3000'));
```

`attachChat` reçoit un serveur HTTP et ne démarre rien lui-même : c’est ce qui permet de le
tester sur un serveur créé par le test, sur un port libre.

## Tester avec `node:test`

Le test démarre un serveur sur le port `0` (le système choisit un port libre), attache la
discussion, puis utilise le client `WebSocket` global de Node.js 24, exactement comme un
navigateur. `once` du module `node:events` sait attendre un événement d’un `EventTarget`
comme le client WebSocket.

```js
// test/chat.test.js — teste la discussion avec de vrais clients WebSocket
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { attachChat } from '../src/chat.js';

// Ouvre un client et attend que la connexion soit établie
async function connect(url) {
  const socket = new WebSocket(url);
  await once(socket, 'open');
  return socket;
}

// Attend le prochain message reçu et le décode
async function nextMessage(socket) {
  const [event] = await once(socket, 'message');
  return JSON.parse(event.data);
}

describe('discussion WebSocket', () => {
  let server;
  let url;

  before(async () => {
    server = http.createServer();
    attachChat(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = `ws://127.0.0.1:${server.address().port}/ws/chat`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  it('diffuse un message valide à tous les clients', async () => {
    const ada = await connect(url);
    const bob = await connect(url);
    const received = nextMessage(bob);
    ada.send(JSON.stringify({ type: 'chat', author: 'Ada', text: 'Bonjour' }));
    const message = await received;
    assert.equal(message.type, 'chat');
    assert.equal(message.author, 'Ada');
    assert.equal(message.text, 'Bonjour');
    ada.close();
    bob.close();
  });

  it('répond par une erreur à un JSON invalide, sans couper la connexion', async () => {
    const ada = await connect(url);
    const received = nextMessage(ada);
    ada.send('coucou');
    assert.deepEqual(await received, { type: 'error', error: 'Message illisible : JSON attendu' });
    assert.equal(ada.readyState, WebSocket.OPEN);
    ada.close();
  });

  it('ferme avec le code 1009 un message trop volumineux', async () => {
    const ada = await connect(url);
    const closed = once(ada, 'close');
    ada.send('x'.repeat(20_000));
    const [event] = await closed;
    assert.equal(event.code, 1009);
  });
});
```

`npm test` :

```text
▶ discussion WebSocket
  ✔ diffuse un message valide à tous les clients (37.329659ms)
  ✔ répond par une erreur à un JSON invalide, sans couper la connexion (12.401199ms)
Erreur WebSocket : Max payload size exceeded
  ✔ ferme avec le code 1009 un message trop volumineux (8.605829ms)
✔ discussion WebSocket (72.081479ms)
ℹ tests 3
ℹ suites 1
ℹ pass 3
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 265.859443
```

Trois points de méthode :

- **on prépare l’attente avant d’agir** : `nextMessage(bob)` est appelé avant
  `ada.send(…)`. Si on attendait après, le message pourrait arriver avant que l’écouteur soit
  posé, et le test resterait bloqué ;
- **on ferme ce qu’on ouvre** : clients fermés à la fin de chaque test, serveur fermé dans
  `after`. Le battement de cœur est arrêté par l’événement `close` du serveur ;
- la ligne `Erreur WebSocket : Max payload size exceeded` vient du journal du serveur : c’est
  l’écouteur `error` qui fait son travail.

## Pièges courants

- **Pas de battement de cœur** : les connexions fantômes s’accumulent dans `wss.clients`, et
  chaque diffusion leur écrit pour rien.
- **`close()` au lieu de `terminate()`** sur une connexion morte : on attend une réponse qui
  ne viendra pas.
- **Se reconnecter immédiatement, en boucle** : le client s’épuise pendant la panne et tous
  les clients reviennent en même temps.
- **Planifier la reconnexion dans `error` et dans `close`** : deux connexions par panne,
  puis quatre…
- **`JSON.parse` sans `try…catch`**, ou validation qui oublie `null`, les tableaux et les
  champs en trop.
- **Garder `maxPayload` par défaut** : 100 Mio par message.
- **Ignorer `bufferedAmount`** quand on envoie beaucoup : la mémoire grossit sans bruit, côté
  navigateur comme côté serveur.
- **Oublier d’arrêter le minuteur** du battement de cœur : le processus (et les tests) ne
  s’arrêtent jamais.

## Exercices

### Exercice 1 — Le retour de 2 000 voisins

Le serveur redémarre et reste indisponible 10 secondes. 2 000 clients utilisent
`reconnectDelay` avec `base = 500` et `max = 30 000`. Après leur troisième échec, dans quel
intervalle leur quatrième tentative est-elle tirée ? Combien de clients, en moyenne,
reviennent chaque seconde pendant cet intervalle ? Et sans gigue ?

:::solution

Après trois échecs, le plafond vaut `min(30000, 500 × 2³) = 4000` ms : chaque client tire un
délai entre 0 et 4 secondes. Les 2 000 clients sont donc répartis sur 4 secondes, soit
**environ 500 par seconde** en moyenne.

```js
const clients = 2000;
const ceilingMs = Math.min(30_000, 500 * 2 ** 3);
console.log(ceilingMs, clients / (ceilingMs / 1000));
```

```text
4000 500
```

Sans gigue, tous attendraient exactement 4 000 ms après leur échec ; comme leurs échecs se
sont produits presque en même temps, ils reviendraient **tous ensemble**, 2 000 poignées de
main dans la même fraction de seconde. La gigue étale la charge ; le délai exponentiel la
réduit au fil des échecs.

:::

### Exercice 2 — Un test de plus

Ajoute à `test/chat.test.js` un test qui vérifie qu’un message `{"type":"admin"}` reçoit la
réponse `{"type":"error","error":"Type de message inconnu"}`.

:::solution

```js norun
it('répond par une erreur à un type de message inconnu', async () => {
  const ada = await connect(url);
  const received = nextMessage(ada); // l’attente est préparée avant l’envoi
  ada.send(JSON.stringify({ type: 'admin', text: 'Tout effacer' }));
  assert.deepEqual(await received, { type: 'error', error: 'Type de message inconnu' });
  ada.close();
});
```

`npm test` affiche une ligne de plus :
`✔ répond par une erreur à un type de message inconnu`. Pour vérifier que le test sert à
quelque chose, retire temporairement la vérification du `type` dans `parseClientMessage` :
il doit échouer.

:::

### Exercice 3 — Rattraper les messages manqués

Après une reconnexion, un voisin ne voit pas les messages envoyés pendant sa coupure. Modifie
le serveur pour qu’il garde les 20 derniers messages et les envoie à chaque nouvelle
connexion sous la forme `{"type":"history","messages":[…]}`. Adapte le client et le test.

:::solution

Dans `attachChat` :

```js norun
const history = []; // les 20 derniers messages, pour les nouveaux venus

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'history', messages: history }));
  // … battement de cœur et écouteur error inchangés …

  ws.on('message', (data, isBinary) => {
    // … contrôle du binaire et validation inchangés …
    const message = { ...result.value, at: new Date().toISOString() };
    history.push(message);
    if (history.length > 20) {
      history.shift();
    }
    broadcast(message);
  });
});
```

Dans le client, on **remplace** la liste plutôt que d’ajouter, sinon une reconnexion
afficherait les messages en double :

```js norun
} else if (message.type === 'history') {
  list.replaceChildren(); // vide la liste
  for (const item of message.messages) {
    show(`${item.author} : ${item.text}`);
  }
}
```

Dans le test, chaque connexion reçoit maintenant d’abord l’historique ; le plus simple est de
le consommer dans `connect` :

```js norun
async function connect(url) {
  const socket = new WebSocket(url);
  const history = nextMessage(socket); // le premier message reçu est l’historique
  await once(socket, 'open');
  socket.history = await history;
  return socket;
}

it('envoie l’historique aux nouveaux venus', async () => {
  const ada = await connect(url);
  const echo = nextMessage(ada);
  ada.send(JSON.stringify({ type: 'chat', author: 'Ada', text: 'Encore là ?' }));
  await echo;
  const bob = await connect(url);
  assert.equal(bob.history.type, 'history');
  assert.equal(bob.history.messages.at(-1).text, 'Encore là ?');
  ada.close();
  bob.close();
});
```

Avec ces changements, les cinq tests passent. L’historique vit en mémoire : il disparaît au
redémarrage. En production, il viendrait de la base de données, et le client pourrait
demander « les messages après tel identifiant », comme `Last-Event-ID` en SSE.

:::

## Récapitulatif

- Une connexion peut mourir sans prévenir. Le serveur envoie des `ping` à intervalle
  régulier et coupe avec `terminate()` celles qui n’ont pas répondu `pong`. Le navigateur
  répond seul aux pings, mais ne peut pas en envoyer.
- WebSocket ne se reconnecte pas tout seul : programme la reconnexion dans `close`, avec un
  délai exponentiel plafonné et de la gigue, et remets le compteur à zéro après un succès.
- Un message reçu est une entrée non fiable : `JSON.parse` protégé, forme et champs vérifiés,
  nouvel objet construit avec les seuls champs attendus.
- Limite la taille des messages avec `maxPayload` (100 Mio par défaut dans `ws`) : au-delà,
  fermeture `1009`.
- `bufferedAmount` mesure ce qui attend d’être envoyé : surveille-le pour les gros envois, et
  coupe côté serveur les clients qui ne suivent plus.
- Teste avec `node:test`, un serveur sur le port `0` et le client `WebSocket` de Node.js, en
  préparant chaque attente avant l’action qui la déclenche.
