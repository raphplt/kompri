---
title: WebSocket, du protocole au code
summary: Comprendre la poignée de main WebSocket, brancher le paquet ws sur le serveur HTTP d’Express et dialoguer avec l’API WebSocket du navigateur.
durationMinutes: 60
sources:
  - title: IETF — RFC 6455, The WebSocket Protocol
    url: https://www.rfc-editor.org/rfc/rfc6455.html
  - title: MDN — WebSocket
    url: https://developer.mozilla.org/fr/docs/Web/API/WebSocket
  - title: MDN — Écrire des applications clientes WebSocket
    url: https://developer.mozilla.org/fr/docs/Web/API/WebSockets_API/Writing_WebSocket_client_applications
  - title: Node.js — Objets globaux (WebSocket)
    url: https://nodejs.org/api/globals.html
---

## Une conversation, pas un fil d’actualité

Le fil d’annonces va du serveur vers les habitants : SSE lui convient parfaitement. La
**discussion du quartier** est différente : chacun écrit, chacun lit, et les messages
partent dans les deux sens à n’importe quel moment. C’est le terrain de **WebSocket**.

Dans cette leçon, tu regardes d’abord ce qui passe sur le réseau, puis tu écris un serveur
avec le paquet `ws` branché sur Express, un client dans le navigateur et un client en ligne de
commande. La version obtenue fonctionne, mais elle est naïve : la leçon se termine en la
faisant tomber, et les deux suivantes la rendront robuste et sûre.

## La poignée de main

Une connexion WebSocket commence par une requête HTTP/1.1 tout à fait ordinaire, avec
quelques en-têtes particuliers. Tu peux l’envoyer toi-même avec curl, une fois le serveur de
cette leçon lancé :

```bash
curl -i -N \
  -H 'Connection: Upgrade' \
  -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' \
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  http://localhost:3000/ws/chat
```

```text
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=

```

curl reste ensuite bloqué : la connexion est ouverte, mais curl ne parle pas WebSocket.
Arrête-le avec Ctrl+C. Ligne par ligne :

- **`Connection: Upgrade`** et **`Upgrade: websocket`** : « je voudrais changer de protocole
  sur cette connexion, pour passer à WebSocket ».
- **`Sec-WebSocket-Version: 13`** : la version du protocole, celle de la RFC 6455.
- **`Sec-WebSocket-Key`** : 16 octets aléatoires encodés en base64, choisis par le client.
- **`101 Switching Protocols`** : le serveur accepte. Tout code autre que `101` signifie un
  refus.
- **`Sec-WebSocket-Accept`** : la preuve que le serveur a compris la demande. La norme fixe le
  calcul : concaténer la clé reçue avec une constante, prendre l’empreinte SHA-1, l’encoder en
  base64. Ce n’est **pas** un mécanisme de sécurité : il empêche seulement qu’un serveur qui
  ne connaît pas WebSocket accepte la connexion par erreur.

Tu peux refaire le calcul :

```js
// accept.js — recalcule Sec-WebSocket-Accept comme le fait le serveur (RFC 6455)
import { createHash } from 'node:crypto';

const key = 'dGhlIHNhbXBsZSBub25jZQ==';
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'; // constante fixée par la norme
const accept = createHash('sha1').update(key + GUID).digest('base64');
console.log(accept);
```

```text
s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

C’est la valeur renvoyée par le serveur ; la clé de l’exemple est d’ailleurs celle que donne
la RFC 6455.

### Après le `101` : des trames

Après la réponse `101`, la connexion TCP ne transporte plus de HTTP. Les deux côtés
échangent des **trames** (*frames*) définies par la RFC 6455 :

- trames de **données** : texte (UTF-8) ou binaire. Un message peut être découpé en plusieurs
  trames, la bibliothèque les réassemble ;
- trames de **contrôle** : `close` (fermeture, avec un code et une raison), `ping` et `pong`
  (vérifier que l’autre côté répond, leçon 5).

Les trames envoyées par le client sont **masquées** (leur contenu est mélangé avec une clé
aléatoire) : la norme l’exige pour éviter que des intermédiaires mal conçus ne prennent ces
octets pour des requêtes HTTP. Tu n’as rien à faire : le navigateur et `ws` s’en chargent.
Ce qu’il faut retenir : une fois la poignée de main passée, **plus de méthodes, plus d’URL,
plus d’en-têtes, plus de codes de statut**. Les messages sont ce que ton application décide.
On utilisera du JSON avec un champ `type`.

Dans les outils de développement de Chrome, une connexion WebSocket apparaît dans l’onglet
Réseau avec le statut `101` (un filtre par type, nommé **WS** ou **Socket** selon la version,
permet de l’isoler), et le détail de la connexion comporte un onglet **Messages** qui affiche
chaque message envoyé ou reçu.

## Le serveur : `ws` branché sur Express

Node.js ne fournit pas de serveur WebSocket. Le paquet de référence est **`ws`** ; au moment
de la rédaction, sa version stable est la 8.23.1. Dans un nouveau dossier `quartier` :

```bash
npm init -y
npm pkg set type=module
npm install express@5 ws@8
```

`ws` n’a aucune dépendance obligatoire. Il propose deux modules natifs facultatifs
(`bufferutil` et `utf-8-validate`) pour accélérer certains traitements : inutiles ici.

### Pourquoi pas une route Express ?

On pourrait penser écrire `app.get('/ws/chat', …)`. Cela ne marche pas : une demande de
changement de protocole n’est **pas** traitée comme une requête ordinaire. Le serveur HTTP de
Node.js émet pour elle un événement spécial, **`upgrade`**, avec le socket TCP brut, et
Express n’est jamais appelé. Conséquence importante : **aucun middleware Express** (journal,
`express.json`, contrôle d’accès) ne s’exécute pour une connexion WebSocket. Tout contrôle
devra se faire dans le gestionnaire `upgrade`.

```js
// server.js — Express et WebSocket sur le même port
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const app = express();
app.use(express.static(path.join(import.meta.dirname, 'public')));

const server = http.createServer(app); // Express traite les requêtes HTTP ordinaires
const wss = new WebSocketServer({ noServer: true }); // ws ne crée pas son propre serveur

// Une demande de passage en WebSocket arrive ici, pas dans Express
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
    if (client.readyState === WebSocket.OPEN) {
      client.send(frame);
    }
  }
}

wss.on('connection', (ws) => {
  console.log(`Connexion ouverte, clients : ${wss.clients.size}`);
  ws.on('error', console.error);

  ws.on('message', (data) => {
    const message = JSON.parse(data); // version naïve : la leçon suivante la rendra robuste
    broadcast({
      type: 'chat',
      author: message.author,
      text: message.text,
      at: new Date().toISOString(),
    });
  });

  ws.on('close', (code) => {
    console.log(`Connexion fermée (code ${code}), clients : ${wss.clients.size}`);
  });
});

server.listen(3000, () => console.log('Discussion du quartier sur http://localhost:3000'));
```

Pas à pas :

1. **`http.createServer(app)`** : une application Express est une fonction qui traite des
   requêtes ; on la confie à un serveur `node:http` créé explicitement, pour pouvoir écouter
   son événement `upgrade`. (`app.listen()` renvoie aussi ce serveur :
   `const server = app.listen(3000)` fonctionnerait de la même façon.)
2. **`new WebSocketServer({ noServer: true })`** : `ws` ne crée pas de serveur et n’écoute
   aucun port ; il attend qu’on lui confie des connexions.
3. **`server.on('upgrade', (req, socket, head) => …)`** : `req` est la requête de poignée de
   main (URL, en-têtes, cookies), `socket` la connexion TCP brute, `head` les premiers
   octets déjà lus après les en-têtes. Ici, on vérifie le chemin. Pour refuser, on écrit à la
   main une réponse HTTP sur le socket, puis on le détruit : il n’y a pas d’objet `res`.
4. **`wss.handleUpgrade(…)`** répond `101`, calcule `Sec-WebSocket-Accept` et crée l’objet
   `ws` qui représente la connexion. On émet ensuite `connection` nous-mêmes, en passant
   `req` pour que le gestionnaire y ait accès.
5. **`wss.clients`** est un `Set` tenu à jour par `ws` : il contient les connexions
   ouvertes. La diffusion vérifie `readyState === WebSocket.OPEN`, car une connexion en
   train de se fermer ne peut plus recevoir : avec `ws`, le message serait perdu sans bruit
   (une erreur n’est signalée que si l’on passe une fonction de rappel à `send`).
6. **`ws.on('message', (data) => …)`** : `data` est un `Buffer` (des octets). `JSON.parse`
   le convertit en texte avant de l’analyser. Un second argument, `isBinary`, indique si le
   message était binaire.
7. **`ws.on('error', …)`** : sans écouteur `error`, une erreur sur une connexion (trame mal
   formée, message trop gros…) devient une exception non gérée (`Unhandled 'error' event`)
   qui arrête le processus. Un essai sans cet écouteur, avec un message trop gros, l’a
   confirmé.
8. **`ws.on('close', (code, reason) => …)`** : la connexion est fermée. `wss.clients` ne la
   contient déjà plus.

## Le client du navigateur

Dans `public/index.html` :

```html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <title>Discussion du quartier</title>
    <script type="module" src="/chat.js"></script>
  </head>
  <body>
    <h1>Discussion du quartier</h1>
    <p>État : <span id="status" role="status">connexion…</span></p>
    <ul id="messages"></ul>
    <form id="chat-form">
      <label>Pseudonyme <input name="author" required maxlength="30"></label>
      <label>Message <input name="text" required maxlength="500" autocomplete="off"></label>
      <button>Envoyer</button>
    </form>
  </body>
</html>
```

```js
// chat.js — le client WebSocket du navigateur
const status = document.querySelector('#status');
const list = document.querySelector('#messages');
const form = document.querySelector('#chat-form');

// ws:// en HTTP, wss:// en HTTPS : même hôte et même port que la page
const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
const socket = new WebSocket(`${protocol}//${location.host}/ws/chat`);

socket.addEventListener('open', () => {
  status.textContent = 'connecté';
});

socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  const item = document.createElement('li');
  item.textContent = `${message.author} : ${message.text}`; // jamais innerHTML
  list.append(item);
});

socket.addEventListener('close', (event) => {
  status.textContent = `déconnecté (code ${event.code})`;
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (socket.readyState !== WebSocket.OPEN) {
    status.textContent = 'pas de connexion : message non envoyé';
    return;
  }
  const data = new FormData(form);
  socket.send(JSON.stringify({ author: data.get('author'), text: data.get('text') }));
  form.elements.text.value = '';
});
```

Lance `node server.js` et ouvre `http://localhost:3000` dans deux fenêtres. Ce qui est écrit
dans l’une apparaît dans les deux. Pour l’instant, chacun choisit son pseudonyme : n’importe
qui peut donc écrire au nom de n’importe qui. La leçon 6 prendra l’auteur dans la session.

Dans un essai avec Chromium, un message contenant `<img src=x onerror=alert(1)>` a été
affiché tel quel, comme du texte : le HTML de l’élément reçu était
`Ada : &lt;img src=x onerror=alert(1)&gt; Qui a perdu un chat roux ?`. Grâce à
`textContent`, le navigateur n’a créé aucune balise. Dans une discussion, chaque message vient
d’un autre utilisateur : c’est exactement la situation d’une XSS stockée si on utilise
`innerHTML`.

## L’API `WebSocket` en détail

### L’URL

Les schémas sont **`ws://`** (non chiffré) et **`wss://`** (chiffré par TLS, comme
`https://`). Le code ci-dessus déduit le bon schéma de la page. MDN indique que les
navigateurs récents acceptent aussi une URL en `http(s)://` ou relative, convertie en
`ws(s)://` ; un essai avec Chromium a bien transformé `new WebSocket('/ws/chat')` en
`ws://localhost:3000/ws/chat`. Le calcul explicite reste le plus lisible.

### Les états

| `readyState` | Constante | Signification |
| --- | --- | --- |
| `0` | `WebSocket.CONNECTING` | Poignée de main en cours |
| `1` | `WebSocket.OPEN` | On peut envoyer et recevoir |
| `2` | `WebSocket.CLOSING` | Fermeture en cours |
| `3` | `WebSocket.CLOSED` | Fermée, ou jamais ouverte |

Envoyer trop tôt est une erreur. Essai dans Chromium, juste après le constructeur :

```text
InvalidStateError: Failed to execute 'send' on 'WebSocket': Still in CONNECTING state.
```

D’où la vérification de `readyState` avant `send`, ou l’attente de l’événement `open`.

### Les événements

- **`open`** : la poignée de main a réussi.
- **`message`** : `event.data` contient une chaîne pour un message texte. Pour un message
  binaire, c’est un `Blob` par défaut (`socket.binaryType` vaut `'blob'`) ou un
  `ArrayBuffer` si on règle `binaryType = 'arraybuffer'`.
- **`error`** : quelque chose s’est mal passé. Comme pour `EventSource`, aucun détail n’est
  donné au code de la page ; la console, elle, affiche par exemple
  `Error during WebSocket handshake: Unexpected response code: 404`.
- **`close`** : toujours émis à la fin, même après `error`. `event.code`, `event.reason` et
  `event.wasClean` décrivent la fermeture.

### Fermer : les codes de fermeture

`socket.close(code, reason)` lance une fermeture propre : une trame `close` part, l’autre côté
répond, puis la connexion TCP est fermée. La RFC 6455 définit des codes :

| Code | Signification |
| --- | --- |
| `1000` | Fermeture normale |
| `1001` | Départ : page fermée, serveur qui s’arrête |
| `1003` | Type de données refusé (par exemple du binaire là où on attend du texte) |
| `1005` | Aucun code reçu : `close()` appelé sans code (jamais envoyé dans une trame) |
| `1006` | Fermeture anormale, sans trame `close` : réseau coupé, processus tué, poignée de main refusée (jamais envoyé dans une trame) |
| `1007` | Données incohérentes (texte qui n’est pas de l’UTF-8 valide) |
| `1008` | Violation de règle (code générique pour un refus) |
| `1009` | Message trop gros |
| `1011` | Erreur inattendue du serveur |

Les codes de `3000` à `3999` sont réservés aux bibliothèques et frameworks (on les enregistre
auprès de l’IANA) ; ceux de `4000` à `4999` sont libres pour ton application. Depuis le
navigateur, `close()` n’accepte que `1000` ou un code entre `3000` et `4999`. Essai :

```text
socket.close(1001)        InvalidAccessError: Failed to execute 'close' on 'WebSocket': The close code must be either 1000, or between 3000 and 4999. 1001 is neither.
socket.close(4000, 'au revoir')   événement close : code 4000, reason « au revoir », wasClean true
```

Dans les journaux du serveur de cet essai, on a vu `1005` (onglet qui appelle `close()` sans
code), `1001` (onglet fermé par le navigateur) et `1006` (curl arrêté avec Ctrl+C, sans
trame `close`). Le code `1006` est aussi ce que reçoit le navigateur quand le serveur
**refuse** la poignée de main : il ne connaît pas le statut HTTP de la réponse.

## Un client en ligne de commande avec Node.js 24

Node.js 24 fournit un **client** `WebSocket` global, compatible avec celui du navigateur
(il n’est plus expérimental depuis Node.js 22.4, d’après la documentation). Pratique pour tester un serveur sans
ouvrir de navigateur :

```js
// client.js — un client WebSocket en ligne de commande, avec le WebSocket natif de Node.js
const socket = new WebSocket('ws://localhost:3000/ws/chat');

socket.addEventListener('open', () => {
  console.log('Connecté');
  socket.send(JSON.stringify({ author: 'Ada', text: 'Bonjour le quartier !' }));
});

socket.addEventListener('message', (event) => {
  console.log('Reçu :', event.data);
  socket.close(1000, 'terminé');
});

socket.addEventListener('close', (event) => {
  console.log(`Fermé : code ${event.code}, raison « ${event.reason} »`);
});
```

```text
Connecté
Reçu : {"type":"chat","author":"Ada","text":"Bonjour le quartier !","at":"2026-12-06T11:38:19.844Z"}
Fermé : code 1000, raison « terminé »
```

Le serveur affiche `Connexion ouverte, clients : 1` puis
`Connexion fermée (code 1000), clients : 0`. Attention : ce client global n’est pas un
serveur, et il n’envoie pas d’en-tête `Origin` contrairement à un navigateur (on y reviendra
à la leçon 6).

## Faire tomber le serveur

Notre serveur fait confiance à ce qu’il reçoit. Envoie-lui un message qui n’est pas du JSON :

```js
// bad.js — un message qui n’est pas du JSON
const socket = new WebSocket('ws://localhost:3000/ws/chat');
socket.addEventListener('open', () => socket.send('coucou'));
socket.addEventListener('close', (event) => console.log(`Fermé : code ${event.code}`));
```

`node bad.js` affiche `Fermé : code 1006`, et le terminal du serveur (extrait : chemins
raccourcis, pile d’appels tronquée à l’endroit marqué `…`) :

```text
Discussion du quartier sur http://localhost:3000
Connexion ouverte, clients : 1
<anonymous_script>:1
coucou
^

SyntaxError: Unexpected token 'c', "coucou" is not valid JSON
    at JSON.parse (<anonymous>)
    at WebSocket.<anonymous> (file:///…/quartier/server.js:40:26)
    at WebSocket.emit (node:events:514:28)
    …

Node.js v24.21.0
```

Le processus s’est **arrêté**. L’exception levée par `JSON.parse` dans l’écouteur `message`
n’est rattrapée par personne : ce n’est pas Express, il n’y a pas de gestionnaire d’erreurs
pour attraper l’exception. Un seul message mal formé, envoyé par n’importe qui, coupe la
discussion pour tous les voisins. Un message valide mais inattendu (`{}` ou `[]`) ne ferait
pas planter, mais diffuserait des `undefined`. La leçon suivante traite ces cas.

:::note[Socket.IO, encore]
Les bibliothèques comme Socket.IO ajoutent par-dessus WebSocket des salons, des accusés de
réception et une reconnexion automatique. Tout ce que tu écris dans cette leçon et les
suivantes, elles le font à ta place, avec leur propre protocole. Les comprendre à la main
reste indispensable pour les configurer et les déboguer.
:::

## Pièges courants

- **Écrire `app.get('/ws/…')`** pour une connexion WebSocket : la route n’est jamais
  appelée. C’est l’événement `upgrade` du serveur HTTP qui reçoit la demande.
- **Croire que les middlewares Express protègent la connexion WebSocket** : aucun ne
  s’exécute pour la poignée de main.
- **`send` avant `open`** : `InvalidStateError`.
- **Diffuser sans vérifier `readyState`** : un message envoyé à une connexion qui se ferme
  est perdu sans bruit, et `send` sur une connexion encore en `CONNECTING` lève une
  exception.
- **Oublier l’écouteur `error` sur chaque `ws`** : une erreur de connexion devient une
  exception non gérée.
- **`JSON.parse` sans protection** dans l’écouteur `message` : un message invalide arrête tout
  le serveur.
- **Confondre `1005`, `1006` et `1000`** : `1006` signale une connexion perdue sans
  fermeture propre, c’est le code à surveiller.
- **`close(1001)` depuis le navigateur** : interdit ; utilise `1000` ou un code de `3000` à
  `4999`.

## Exercices

### Exercice 1 — Lire une poignée de main

Voici une réponse à une demande de passage en WebSocket. Que s’est-il passé ? Que voit le code
JavaScript de la page ?

```http
HTTP/1.1 404 Not Found
Connection: close

```

:::solution

Le serveur a refusé la poignée de main : il n’a pas répondu `101 Switching Protocols`. Dans
notre serveur, c’est le gestionnaire `upgrade` qui renvoie `404` quand le chemin n’est pas
`/ws/chat`. La page ne voit pas ce statut : elle reçoit un événement `error`, puis un
événement `close` avec le code `1006`. Seule la console affiche
`Unexpected response code: 404`. Pour diagnostiquer, il faut donc regarder l’onglet Réseau
ou la console, pas le code de fermeture.

:::

### Exercice 2 — Le nombre de voisins connectés

Ajoute au serveur l’envoi à tous d’un message `{ "type": "presence", "count": N }` à chaque
connexion et à chaque déconnexion. Côté navigateur, affiche le nombre dans un
`<p id="presence">`.

:::solution

Côté serveur, deux lignes dans le gestionnaire `connection` :

```js norun
wss.on('connection', (ws) => {
  console.log(`Connexion ouverte, clients : ${wss.clients.size}`);
  broadcast({ type: 'presence', count: wss.clients.size });
  // … écouteurs error et message inchangés …
  ws.on('close', (code) => {
    console.log(`Connexion fermée (code ${code}), clients : ${wss.clients.size}`);
    broadcast({ type: 'presence', count: wss.clients.size });
  });
});
```

Dans le gestionnaire `close`, `wss.clients` ne contient déjà plus la connexion fermée : le
nombre est juste. Un client qui reste connecté pendant qu’un second arrive puis repart
reçoit :

```text
{"type":"presence","count":1}
{"type":"presence","count":2}
{"type":"presence","count":1}
```

Côté navigateur, le message n’est plus toujours de type `chat` : on aiguille selon `type`.

```js norun
const presence = document.querySelector('#presence');

socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.type === 'presence') {
    presence.textContent = `Voisins connectés : ${message.count}`;
  } else if (message.type === 'chat') {
    const item = document.createElement('li');
    item.textContent = `${message.author} : ${message.text}`;
    list.append(item);
  }
});
```

C’est l’intérêt du champ `type` : un seul canal transporte plusieurs sortes de messages.

:::

### Exercice 3 — Quel code de fermeture ?

Quel code le serveur reçoit-il dans son écouteur `close` dans chacun de ces cas ?

1. La page appelle `socket.close()`.
2. La page appelle `socket.close(4001, 'déconnexion')`.
3. L’utilisateur ferme l’onglet.
4. Le portable de l’utilisateur perd le réseau, puis le serveur finit par détecter la perte.
5. La page appelle `socket.close(1008)`.

:::solution

1. `1005` : fermeture propre, mais sans code dans la trame.
2. `4001` : un code applicatif, autorisé depuis le navigateur.
3. `1001` : le navigateur annonce un départ.
4. `1006` : aucune trame `close` n’a été échangée. La leçon suivante montre comment détecter
   cette perte plus vite.
5. Aucun : l’appel lève `InvalidAccessError` dans la page et la connexion reste ouverte.
   La RFC permet aux deux côtés d’envoyer `1008`, mais l’API du navigateur ne laisse la page
   utiliser que `1000` et les codes de `3000` à `4999`.

:::

## Récapitulatif

- Une connexion WebSocket commence par une requête HTTP/1.1 avec `Upgrade: websocket` ; le
  serveur accepte en répondant `101 Switching Protocols` et `Sec-WebSocket-Accept`.
- Ensuite, plus de HTTP : des trames texte, binaires, `ping`, `pong` et `close`.
- Avec Express, on crée le serveur `node:http`, on écoute son événement `upgrade` et on
  confie la connexion à `ws` (`noServer: true`, `handleUpgrade`). Aucun middleware Express ne
  s’exécute pour une connexion WebSocket.
- `wss.clients` liste les connexions ; on n’envoie qu’à celles dont `readyState` vaut `OPEN`.
- Côté navigateur : `new WebSocket(url)`, les événements `open`, `message`, `error`, `close`,
  et `send` seulement à l’état `OPEN`.
- Les codes de fermeture racontent ce qui s’est passé : `1000` normal, `1001` départ, `1005`
  sans code, `1006` connexion perdue.
- Node.js 24 a un client `WebSocket` global, utile pour tester ; le serveur vient de `ws`.
- Un `JSON.parse` non protégé dans `message` suffit à arrêter le serveur pour tout le monde.
