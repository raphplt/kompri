---
title: Sécuriser une connexion temps réel
summary: Authentifier la poignée de main par le cookie de session, vérifier l’origine contre le détournement de WebSocket, limiter connexions et débit, chiffrer avec wss:// et afficher sans XSS.
durationMinutes: 75
sources:
  - title: OWASP — WebSocket Security Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html
  - title: IETF — RFC 6455 (section 10, considérations de sécurité)
    url: https://www.rfc-editor.org/rfc/rfc6455.html
  - title: MDN — En-tête Origin
    url: https://developer.mozilla.org/fr/docs/Web/HTTP/Reference/Headers/Origin
---

## Pourquoi le temps réel demande une attention particulière

Une connexion temps réel cumule plusieurs particularités qui, ensemble, ouvrent des failles
qu’une API ordinaire n’a pas :

- elle **dure** : une décision prise à l’ouverture (« cette personne a le droit ») reste en
  vigueur des heures ;
- avec WebSocket, elle **contourne Express** : aucun middleware ne s’exécute pour la poignée
  de main, tous les contrôles sont à écrire dans le gestionnaire `upgrade` ;
- le navigateur y joint **automatiquement les cookies**, y compris quand c’est une autre page
  qui ouvre la connexion ;
- WebSocket **n’est pas soumis à CORS** : n’importe quelle page peut ouvrir une connexion vers
  ton serveur et lire les messages reçus. C’est au serveur de dire non ;
- chaque connexion ouverte **consomme** de la mémoire : un attaquant peut en ouvrir beaucoup,
  ou envoyer des milliers de messages par seconde ;
- ce qui est reçu est **rediffusé à tous** : un message piégé atteint toute la discussion.

Cette leçon traite ces points un par un sur la discussion du quartier, puis montre comment
appliquer les mêmes règles au flux SSE. Le résultat suit les recommandations de la fiche
WebSocket Security de l’OWASP.

## Le projet de la leçon

```text
quartier/
  public/
    index.html     formulaire de connexion + discussion
    chat.js        client : connexion, puis WebSocket avec reconnexion
  src/
    sessions.js    sessions en mémoire et lecture du cookie
    rate-limit.js  seau à jetons
    messages.js    validation (sans le champ author)
    chat.js        attachChat(server, { allowedOrigins })
    server.js      Express : page, route de connexion, démarrage
  test/
    security.test.js
  evil/
    evil.js        un « site tiers » pour la démonstration
```

Les tests de la leçon 5 (`test/chat.test.js`) ne passent plus tels quels : la poignée de main
exige désormais une origine autorisée et un cookie de session. Remplace-les par
`test/security.test.js`, présenté en fin de leçon, ou adapte-les avec le client du paquet `ws`
comme lui.

## S’authentifier à la poignée de main

### Le cookie de session

Le cours « Authentification et sessions » construit une vraie connexion avec mot de passe et
sessions en base. Ici, une version **simplifiée** suffit pour se concentrer sur le temps
réel : la personne donne son nom, le serveur crée une session en mémoire et pose un cookie
`sid` contenant un jeton aléatoire. Les règles importantes sont tout de même respectées :
jeton imprévisible, expiration côté serveur, cookie `HttpOnly` et `SameSite`.

```js
// sessions.js — sessions en mémoire, version simplifiée pour cette leçon
import { randomBytes } from 'node:crypto';

export const SESSION_COOKIE = 'sid';
const SESSION_DURATION_MS = 2 * 60 * 60 * 1000; // deux heures
const sessions = new Map(); // jeton -> { name, expiresAt }

export function createSession(name) {
  const token = randomBytes(32).toString('base64url'); // 256 bits imprévisibles
  sessions.set(token, { name, expiresAt: Date.now() + SESSION_DURATION_MS });
  return token;
}

export function findSession(token) {
  const session = token ? sessions.get(token) : undefined;
  if (!session || session.expiresAt <= Date.now()) {
    return null;
  }
  return session;
}

// Lit un cookie dans l’en-tête Cookie brut (« a=1; sid=xyz »)
export function readCookie(header, name) {
  for (const part of (header ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      return rest.join('=');
    }
  }
  return null;
}
```

```js
// server.js — application complète : connexion, page et discussion
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { attachChat } from './chat.js';
import { SESSION_COOKIE, createSession } from './sessions.js';

const isProduction = process.env.NODE_ENV === 'production';
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000').split(',');

const app = express();
app.use(express.json());
app.use(express.static(path.join(import.meta.dirname, '..', 'public')));

// Connexion simplifiée : un vrai projet vérifierait un mot de passe
app.post('/api/login', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (name === '' || name.length > 30) {
    res.status(400).json({ error: 'Le nom doit contenir entre 1 et 30 caractères' });
    return;
  }
  res.cookie(SESSION_COOKIE, createSession(name), {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  });
  res.json({ name });
});

const server = http.createServer(app);
attachChat(server, { allowedOrigins });

server.listen(3000, () => console.log('Discussion du quartier sur http://localhost:3000'));
```

La page `index.html` ajoute un formulaire de connexion avant la discussion, et le champ
« Pseudonyme » disparaît :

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
    <form id="login-form">
      <label>Ton nom <input name="name" required maxlength="30"></label>
      <button>Se connecter</button>
    </form>
    <p>État : <span id="status" role="status">non connecté</span></p>
    <ul id="messages"></ul>
    <form id="chat-form">
      <label>Message <input name="text" required maxlength="500" autocomplete="off"></label>
      <button>Envoyer</button>
    </form>
  </body>
</html>
```

### Vérifier la session dans `upgrade`

Le navigateur envoie le cookie `sid` avec la requête de poignée de main, comme avec n’importe
quelle requête vers le même site. Le gestionnaire `upgrade` le lit dans
`req.headers.cookie`, retrouve la session et **refuse** la connexion s’il n’y en a pas. Une
fois la connexion acceptée, l’identité est passée au gestionnaire `connection` : chaque
message reçu sur cette connexion sera attribué à cette personne.

Voici le module complet ; les sections suivantes expliquent chacun des contrôles.

```js
// chat.js — la discussion en WebSocket, authentifiée et limitée
import { STATUS_CODES } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { parseClientMessage } from './messages.js';
import { SESSION_COOKIE, findSession, readCookie } from './sessions.js';
import { createTokenBucket } from './rate-limit.js';

const MAX_PAYLOAD_BYTES = 16 * 1024;
const MAX_BUFFERED_BYTES = 1024 * 1024;
const MAX_CONNECTIONS_PER_USER = 5;

// Refuse la poignée de main avec une vraie réponse HTTP, puis ferme le socket TCP
function rejectUpgrade(socket, status) {
  socket.write(`HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

export function attachChat(server, { allowedOrigins, heartbeatMs = 30_000 }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });
  const connectionsByUser = new Map(); // nom -> nombre de connexions ouvertes

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy()); // une erreur réseau ici ne doit pas tout arrêter
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== '/ws/chat') {
      rejectUpgrade(socket, 404);
      return;
    }
    // 1. L’origine : la page qui ouvre la connexion doit être la nôtre
    const origin = req.headers.origin;
    if (!allowedOrigins.includes(origin)) {
      console.warn(`Poignée de main refusée : origine ${origin ?? '(absente)'}`);
      rejectUpgrade(socket, 403);
      return;
    }
    // 2. L’identité : le cookie de session, envoyé par le navigateur avec la poignée de main
    const user = findSession(readCookie(req.headers.cookie, SESSION_COOKIE));
    if (!user) {
      rejectUpgrade(socket, 401);
      return;
    }
    // 3. Les ressources : pas plus de cinq connexions par personne
    const open = connectionsByUser.get(user.name) ?? 0;
    if (open >= MAX_CONNECTIONS_PER_USER) {
      rejectUpgrade(socket, 429);
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, user);
    });
  });

  function broadcast(message) {
    const frame = JSON.stringify(message);
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (client.bufferedAmount > MAX_BUFFERED_BYTES) {
        client.terminate();
        continue;
      }
      client.send(frame);
    }
  }

  wss.on('connection', (ws, req, user) => {
    connectionsByUser.set(user.name, (connectionsByUser.get(user.name) ?? 0) + 1);
    console.log(`Connexion de ${user.name} depuis ${req.socket.remoteAddress}`);
    const bucket = createTokenBucket({ capacity: 5, refillPerSecond: 1 });

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('error', (error) => {
      console.error(`Erreur WebSocket (${user.name}) :`, error.message);
    });

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        ws.close(1003, 'Messages texte uniquement');
        return;
      }
      if (!bucket.tryRemove()) {
        ws.send(JSON.stringify({ type: 'error', error: 'Trop de messages : patiente un peu' }));
        return;
      }
      const result = parseClientMessage(data.toString());
      if (!result.ok) {
        ws.send(JSON.stringify({ type: 'error', error: result.error }));
        return;
      }
      // L’auteur vient de la session, jamais du message
      broadcast({ ...result.value, author: user.name, at: new Date().toISOString() });
    });

    ws.on('close', (code) => {
      const remaining = connectionsByUser.get(user.name) - 1;
      if (remaining === 0) {
        connectionsByUser.delete(user.name);
      } else {
        connectionsByUser.set(user.name, remaining);
      }
      console.log(`Déconnexion de ${user.name} (code ${code})`);
    });
  });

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

Ce qui change par rapport à la leçon 5 :

- **`rejectUpgrade`** répond un vrai statut HTTP (`401`, `403`, `404`, `429`) avant de fermer
  le socket. `STATUS_CODES` de `node:http` fournit la phrase (`Unauthorized`…). Le navigateur
  ne montre pas ce statut à la page (elle voit `1006`), mais il apparaît dans l’onglet Réseau,
  dans les journaux et dans les tests ;
- les contrôles ont lieu **avant** `handleUpgrade` : une connexion refusée ne coûte presque
  rien, aucune connexion WebSocket n’est créée ;
- **l’auteur vient de la session**. Dans la leçon 4, le client envoyait `author` : n’importe
  qui pouvait écrire au nom de n’importe qui. Désormais, `messages.js` ne lit plus ce champ
  (il valide seulement `type` et `text`) et le serveur ajoute `author: user.name`. Un client
  qui envoie quand même `"author": "Maire"` est ignoré ;
- le nombre de connexions est compté **par personne**. Dans un vrai projet, on compterait
  par identifiant d’utilisateur ; ici, le nom sert d’identifiant.

Dans `src/messages.js`, seule la validation change : on retire tout ce qui concerne `author`.

```diff
-  if (typeof message.author !== 'string' || typeof message.text !== 'string') {
-    return { ok: false, error: 'Les champs author et text sont obligatoires' };
+  if (typeof message.text !== 'string') {
+    return { ok: false, error: 'Le champ text est obligatoire' };
   }
-  const author = message.author.trim();
   const text = message.text.trim();
-  if (author === '' || author.length > 30) {
-    return { ok: false, error: 'Le pseudonyme doit contenir entre 1 et 30 caractères' };
-  }
   if (text === '' || text.length > MAX_TEXT_LENGTH) {
     return { ok: false, error: `Le message doit contenir entre 1 et ${MAX_TEXT_LENGTH} caractères` };
   }
-  return { ok: true, value: { type: 'chat', author, text } };
+  return { ok: true, value: { type: 'chat', text } };
```

Le client, enfin : il se connecte d’abord par `fetch`, ce qui pose le cookie, puis ouvre la
connexion WebSocket.

```js
// chat.js — connexion, puis discussion avec reconnexion automatique
const status = document.querySelector('#status');
const list = document.querySelector('#messages');
const loginForm = document.querySelector('#login-form');
const chatForm = document.querySelector('#chat-form');

const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
const url = `${protocol}//${location.host}/ws/chat`;
let attempt = 0;
let socket;

function reconnectDelay(failures) {
  const ceiling = Math.min(30_000, 500 * 2 ** failures);
  return Math.round(Math.random() * ceiling);
}

function show(text, className) {
  const item = document.createElement('li');
  item.textContent = text; // le texte d’un voisin n’est jamais interprété comme du HTML
  if (className) {
    item.className = className;
  }
  list.append(item);
}

function connect() {
  socket = new WebSocket(url); // le cookie de session part avec la poignée de main
  socket.addEventListener('open', () => {
    attempt = 0;
    status.textContent = 'connecté';
  });
  socket.addEventListener('message', (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (message.type === 'chat') {
      show(`${message.author} : ${message.text}`);
    } else if (message.type === 'error') {
      show(`Erreur : ${message.error}`, 'error');
    }
  });
  socket.addEventListener('close', (event) => {
    const delay = reconnectDelay(attempt);
    attempt += 1;
    status.textContent = `déconnecté (code ${event.code}), nouvel essai dans ${(delay / 1000).toFixed(1)} s`;
    setTimeout(connect, delay);
  });
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = new FormData(loginForm).get('name');
  const response = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) {
    status.textContent = 'connexion refusée';
    return;
  }
  loginForm.hidden = true;
  connect();
});

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (socket?.readyState !== WebSocket.OPEN) {
    status.textContent = 'pas de connexion : message non envoyé';
    return;
  }
  socket.send(JSON.stringify({ type: 'chat', text: chatForm.elements.text.value }));
  chatForm.elements.text.value = '';
});
```

Lance `npm start`, ouvre deux navigateurs (ou une fenêtre normale et une fenêtre de
navigation privée, qui n’ont pas les mêmes cookies), connecte-toi sous deux noms différents
et discute. Le serveur affiche par exemple :

```text
Discussion du quartier sur http://localhost:3000
Connexion de Ada depuis 127.0.0.1
Connexion de Bob depuis 127.0.0.1
```

### Et le jeton dans l’URL ?

`new WebSocket(url)`, comme `new EventSource(url)`, ne permet pas d’ajouter un en-tête
`Authorization`. Quand le cookie n’est pas utilisable (serveur temps réel sur un autre
domaine, application mobile), on voit souvent passer le jeton dans l’URL :
`wss://chat.example.fr/ws?token=…`. C’est risqué : les URL sont écrites dans les journaux
d’accès du serveur, des proxys et des outils de supervision, où un jeton de session n’a rien
à faire. Deux nuances, selon l’OWASP et le bon sens :

- **le premier message** est la solution recommandée par l’OWASP : la connexion s’ouvre, le
  client envoie `{"type":"auth","token":"…"}`, et le serveur n’accepte rien d’autre tant que
  ce message n’est pas validé, puis ferme la connexion si rien n’arrive dans un court délai.
  Le jeton ne doit pas non plus finir dans les journaux de messages ;
- si l’URL est inévitable, on n’y met **pas le jeton de session** mais un **ticket** : une
  valeur aléatoire obtenue juste avant par un `fetch` authentifié, valable quelques secondes
  et **une seule fois**. Même lu dans un journal, il ne sert plus à rien.

Quand la page et le serveur sont sur le même site, le cookie de session reste le plus simple
et le plus sûr : il n’apparaît ni dans l’URL ni dans le code JavaScript (`HttpOnly`).

### Une connexion qui survit à la session

La session est vérifiée **une fois**, à la poignée de main. Si la personne se déconnecte
dans un autre onglet, ou si sa session expire, la connexion WebSocket déjà ouverte continue
de fonctionner. Pour une application sensible, il faut donc soit fermer les connexions de
l’utilisateur au moment de la déconnexion (garder pour cela, par utilisateur, l’ensemble de
ses connexions), soit revérifier la session périodiquement, par exemple dans le battement de
cœur. L’OWASP recommande aussi de renouveler les jetons des connexions de longue durée.

## Vérifier l’origine : le détournement de WebSocket

### L’attaque

Le **Cross-Site WebSocket Hijacking** (CSWSH, détournement de WebSocket intersite) est le
cousin du CSRF. Ada est connectée à la discussion du quartier. Elle visite une autre page,
qui contient ce script :

```js
// evil.js — la page d’un site tiers, qui tente d’utiliser la session de la victime
import http from 'node:http';

const page = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Jeu concours</title></head>
<body><p>Gagne un vélo !</p>
<script>
  const socket = new WebSocket('ws://localhost:3000/ws/chat');
  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ type: 'chat', text: 'Je vends mon vélo, virement d’avance svp' }));
    document.title = 'ouvert';
  });
  socket.addEventListener('message', (event) => {
    document.title = 'lu : ' + event.data.slice(0, 60);
  });
  socket.addEventListener('close', (event) => { document.title = 'fermé ' + event.code; });
</script></body></html>`;

http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(page);
}).listen(4000, () => console.log('Site tiers sur http://localhost:4000'));
```

Le navigateur d’Ada ouvre la connexion vers `ws://localhost:3000/ws/chat` **avec ses
cookies**, si les règles `SameSite` le permettent. Et comme WebSocket n’est pas soumis à la
politique de même origine, la page tierce peut **envoyer** des messages au nom d’Ada et
**lire** tout ce que la discussion diffuse.

Essai avec Chromium : Ada se connecte sur `http://localhost:3000`, puis ouvre la page tierce
servie sur deux adresses différentes. On compare le serveur de la leçon **sans** la
vérification de l’origine (bloc « 1. L’origine » retiré) et **avec**.

| Page qui ouvre la connexion | Cookie `sid` (`SameSite=Lax`) envoyé ? | Sans vérification de l’origine | Avec vérification |
| --- | --- | --- | --- |
| `http://localhost:3000` (la nôtre) | Oui | Acceptée | Acceptée |
| `http://localhost:4000` (même site, autre origine) | Oui | **Acceptée** : message publié au nom d’Ada, messages de Bob lus | Refusée (`403`) |
| `http://127.0.0.1:4000` (autre site) | Non | Refusée (`401`, pas de session) | Refusée (`403`) |

Sans vérification, la page de `localhost:4000` a publié « Je vends mon vélo, virement d’avance
svp » au nom d’Ada, et son titre est devenu
`lu : {"type":"chat","text":"Rendez-vous à 18 h devant la boulange` : elle lisait les
messages de Bob. Avec la vérification, le serveur a journalisé :

```text
Poignée de main refusée : origine http://localhost:4000
Poignée de main refusée : origine http://127.0.0.1:4000
```

### Pourquoi `SameSite` ne suffit pas

Deux notions à ne pas confondre (le cours « Sécurité web essentielle » les détaille) :
l’**origine** est le triplet schéma, hôte, port ; le **site** ne regarde que le schéma et le
domaine enregistrable (`example.fr` pour `blog.example.fr`). `localhost:4000` et `localhost:3000` sont
deux origines différentes, mais le **même site** : le cookie `SameSite=Lax` est envoyé. En
production, c’est la situation d’un autre sous-domaine (`blog.example.fr` piraté, face à
`app.example.fr`). `SameSite` protège bien contre un site complètement différent (troisième
ligne), et il faut le garder, mais seule la vérification de l’en-tête `Origin` ferme la porte
à toute page qui n’est pas la tienne. Les navigateurs ne traitent d’ailleurs pas tous de la
même façon un cookie sans attribut `SameSite` : pose-le toujours explicitement.

### La vérification

Le navigateur envoie **toujours** l’en-tête `Origin` avec une poignée de main WebSocket, et
une page ne peut pas le modifier. Le serveur compare cet en-tête à une **liste d’origines
autorisées**, en égalité stricte :

```js norun
const origin = req.headers.origin;
if (!allowedOrigins.includes(origin)) {
  rejectUpgrade(socket, 403);
  return;
}
```

- **Liste exacte**, jamais de test du type `origin.includes('example.fr')` ou
  `origin.endsWith('example.fr')` : `https://example.fr.evil.com` et
  `https://notexample.fr` passeraient.
- **En-tête absent : refus.** Un navigateur l’envoie toujours ; son absence signale un autre
  type de client.
- **Configuration par l’environnement** : `ALLOWED_ORIGINS=https://quartier.example.fr` en
  production.

Ce contrôle protège les **utilisateurs de navigateurs** contre les pages tierces. Il ne
« certifie » pas le client : un programme hors navigateur peut écrire l’`Origin` qu’il veut.
Le client `WebSocket` de Node.js n’en envoie aucun par défaut, et le client de `ws` accepte
une option `origin`. C’est pourquoi l’origine **et** la session sont vérifiées : un script
peut mentir sur l’origine, mais il n’a pas le cookie de la victime.

## Limiter les ressources

Un serveur temps réel doit résister à un client qui abuse, volontairement ou par bug. Les
limites de notre discussion :

| Ressource | Limite | Réaction |
| --- | --- | --- |
| Taille d’un message | `maxPayload` de 16 Kio (leçon 5) | Fermeture `1009` |
| Connexions par personne | 5 | Poignée de main refusée, `429` |
| Débit de messages | rafale de 5, puis 1 par seconde | Message d’erreur, message ignoré |
| Client trop lent | 1 Mio en attente | `terminate()` |
| Connexions mortes | battement de cœur de 30 s | `terminate()` |

L’OWASP recommande de limiter le nombre de connexions par utilisateur (ou par adresse IP
quand l’utilisateur n’est pas identifié), de fixer une taille maximale de message (de l’ordre
de 64 Kio ou moins) et de limiter le débit ; elle cite 100 messages par minute comme point de
départ courant. Une limite globale (refuser avec `503` au-delà de N connexions au total)
protège en plus le serveur dans son ensemble.

### Le seau à jetons

Pour limiter le débit sans gêner un usage normal, on utilise un **seau à jetons** (*token
bucket*) : chaque message consomme un jeton ; le seau contient au plus `capacity` jetons et
se remplit de `refillPerSecond` jetons par seconde. On peut donc envoyer une petite rafale,
puis on est ramené au débit moyen.

```js
// Un seau à jetons : une rafale autorisée, puis un débit moyen
function createTokenBucket({ capacity, refillPerSecond, now = Date.now }) {
  let tokens = capacity;
  let last = now();
  return {
    tryRemove() {
      const current = now();
      tokens = Math.min(capacity, tokens + ((current - last) / 1000) * refillPerSecond);
      last = current;
      if (tokens < 1) {
        return false;
      }
      tokens -= 1;
      return true;
    },
  };
}

// Une horloge simulée, pour ne pas attendre de vraies secondes
let fakeNow = 0;
const bucket = createTokenBucket({ capacity: 5, refillPerSecond: 1, now: () => fakeNow });

const burst = [];
for (let i = 0; i < 7; i += 1) {
  burst.push(bucket.tryRemove());
}
console.log('7 messages d’un coup :', burst.join(' '));

fakeNow += 2500; // 2,5 secondes plus tard : 2,5 jetons regagnés
console.log('après 2,5 s :', [bucket.tryRemove(), bucket.tryRemove(), bucket.tryRemove()].join(' '));
```

```text
7 messages d’un coup : true true true true true false false
après 2,5 s : true true false
```

Dans le projet, c’est le module `src/rate-limit.js`, avec `export` devant la fonction. Le
paramètre `now` remplace l’horloge pendant les essais, comme le paramètre `random` de la
leçon 5. Avec la discussion lancée, un client qui envoie sept messages d’un coup (en se
faisant passer pour `"author": "Maire"`) reçoit :

```text
{"type":"chat","text":"message 1","author":"Ada","at":"…"}
{"type":"chat","text":"message 2","author":"Ada","at":"…"}
{"type":"chat","text":"message 3","author":"Ada","at":"…"}
{"type":"chat","text":"message 4","author":"Ada","at":"…"}
{"type":"chat","text":"message 5","author":"Ada","at":"…"}
{"type":"error","error":"Trop de messages : patiente un peu"}
{"type":"error","error":"Trop de messages : patiente un peu"}
```

Le seau est créé **par connexion**. Une personne qui ouvre cinq connexions peut donc envoyer
cinq fois plus : pour une limite stricte par personne, il faudrait un seau par utilisateur,
partagé entre ses connexions. Et comme tout ce qui vit en mémoire, ces compteurs ne valent
que pour un seul processus.

## Chiffrer : `wss://`

`ws://` circule en clair : n’importe qui sur le chemin (Wi-Fi public, réseau de l’hôtel)
peut lire les messages **et le cookie de session** envoyé à la poignée de main. En
production, on utilise **`wss://`**, WebSocket dans TLS, exactement comme `https://`.

En pratique, Node.js ne gère pas lui-même les certificats : un **proxy inverse** (Caddy,
Nginx) reçoit les connexions HTTPS et `wss://`, déchiffre, et transmet à Node.js en clair sur
la machine. Trois conséquences :

- le proxy doit être configuré pour relayer la demande de changement de protocole
  (`Upgrade`) et ne pas couper les connexions inactives trop vite ;
- la page en HTTPS **doit** utiliser `wss://` : c’est pourquoi le client calcule `wss:` à
  partir de `location.protocol` (essai ci-dessous) ;
- les réglages de production suivent : `NODE_ENV=production` (cookie `Secure`),
  `ALLOWED_ORIGINS=https://…`. Derrière un proxy, `req.socket.remoteAddress` est l’adresse du
  proxy : une limite par adresse IP devrait lire l’en-tête transmis par le proxy, et seulement
  si l’on fait confiance à ce proxy.

Essai avec Chromium sur une page HTTPS qui tente
`new WebSocket('ws://quartier.example.fr/…')` : le constructeur lève une exception, et la
console signale un contenu mixte (*mixed content*) bloqué. Seule exception, utile en développement : `ws://localhost` reste autorisé, car le
navigateur considère `localhost` comme sûr.

```text
SecurityError: Failed to construct 'WebSocket': An insecure WebSocket connection may not be initiated from a page loaded over HTTPS.
```

## Afficher sans XSS

Dans une discussion, **chaque message est écrit par un autre utilisateur** et affiché chez
tout le monde : c’est la situation exacte d’une XSS stockée. Le client utilise
`textContent`. Essai avec Chromium : Bob envoie le message suivant.

```text
<img src=x onerror=alert(1)> Qui a perdu un chat roux ?
```

Chez Ada, le HTML de l’élément de liste est :

```text
Bob : &lt;img src=x onerror=alert(1)&gt; Qui a perdu un chat roux ?
```

Le texte est affiché tel quel, aucune balise n’est créée, aucun script ne s’exécute. Avec
`item.innerHTML = …`, l’image invalide déclencherait son `onerror` chez **tous** les voisins
connectés, avec la session de chacun. Trois règles :

- `textContent` (ou `createElement` + `textContent`) pour tout ce qui vient du réseau,
  **noms compris** : le nom choisi à la connexion est lui aussi une saisie ;
- ne pas compter sur la validation côté serveur pour « nettoyer » le HTML : le serveur
  vérifie longueurs et types, l’échappement se fait à l’affichage ;
- la même règle vaut pour les annonces SSE.

## Le flux SSE aussi

Tout ce qui précède s’applique au fil d’annonces, plus simplement, car SSE est du HTTP
ordinaire : les middlewares Express s’exécutent.

```js norun
// Middleware : retrouve la session à partir du cookie, ou répond 401
function requireSession(req, res, next) {
  const user = findSession(readCookie(req.headers.cookie, SESSION_COOKIE));
  if (!user) {
    res.status(401).json({ error: 'Connexion requise' });
    return;
  }
  req.user = user;
  next();
}

app.get('/api/announcements/stream', requireSession, (req, res) => {
  // … la route de la leçon 2, inchangée …
});
```

Essai avec curl : sans cookie, `HTTP/1.1 401 Unauthorized` ; avec un cookie valide, le flux
s’ouvre. Côté navigateur, on l’a vu à la leçon 3 : un `401` passe l’`EventSource` à l’état
`CLOSED`, sans nouvelle tentative. La route qui **publie** une annonce est une route `POST`
ordinaire : authentification, autorisation (seule la mairie publie) et protection CSRF du
cours de sécurité s’appliquent. Pour l’origine, un flux SSE est protégé par CORS : une page
tierce peut déclencher la requête, mais pas lire la réponse sans autorisation explicite.
Limite aussi le nombre de flux ouverts par personne, comme pour WebSocket.

## Journaliser sans fuite

Les journaux d’accès HTTP ne voient que la poignée de main, pas les messages. L’OWASP
conseille de journaliser les événements de connexion et de déconnexion (avec l’identité,
l’adresse et l’origine), les refus d’authentification ou d’origine, les dépassements de
limites et les messages invalides. Elle conseille surtout de **ne jamais** journaliser le
contenu complet des messages, les jetons, les identifiants de session ni les données
personnelles. Notre serveur journalise `Connexion de Ada depuis 127.0.0.1`, les origines
refusées et les codes de fermeture : jamais le cookie, jamais le texte des messages.

## Tester la poignée de main

Les refus se testent sans navigateur. Le client du paquet `ws` permet de choisir l’en-tête
`Origin` et d’ajouter un cookie, et son événement `unexpected-response` donne le statut d’un
refus. La session est créée directement avec `createSession`.

```js
// test/security.test.js — la poignée de main refuse ce qu’elle doit refuser
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { WebSocket as WsClient } from 'ws';
import { attachChat } from '../src/chat.js';
import { createSession } from '../src/sessions.js';

const ORIGIN = 'http://localhost:3000';

// Tente une poignée de main ; renvoie le client ouvert, ou le statut HTTP du refus
function handshake(url, options) {
  return new Promise((resolve) => {
    const client = new WsClient(url, options);
    client.on('open', () => resolve({ status: 101, client }));
    client.on('unexpected-response', (req, res) => {
      resolve({ status: res.statusCode });
      req.destroy();
    });
    client.on('error', () => {});
  });
}

describe('poignée de main sécurisée', () => {
  let server;
  let url;
  const cookie = `sid=${createSession('Ada')}`;

  before(async () => {
    server = http.createServer();
    attachChat(server, { allowedOrigins: [ORIGIN] });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = `ws://127.0.0.1:${server.address().port}/ws/chat`;
  });

  after(() => server.close());

  it('refuse une origine inconnue (403)', async () => {
    const { status } = await handshake(url, { origin: 'http://localhost:4000', headers: { Cookie: cookie } });
    assert.equal(status, 403);
  });

  it('refuse une connexion sans session (401)', async () => {
    const { status } = await handshake(url, { origin: ORIGIN });
    assert.equal(status, 401);
  });

  it('accepte une session valide, et pas plus de cinq connexions', async () => {
    const clients = [];
    for (let i = 0; i < 5; i += 1) {
      const { status, client } = await handshake(url, { origin: ORIGIN, headers: { Cookie: cookie } });
      assert.equal(status, 101);
      clients.push(client);
    }
    const sixth = await handshake(url, { origin: ORIGIN, headers: { Cookie: cookie } });
    assert.equal(sixth.status, 429);
    for (const client of clients) {
      client.close();
    }
  });
});
```

```text
Poignée de main refusée : origine http://localhost:4000
▶ poignée de main sécurisée
  ✔ refuse une origine inconnue (403) (8.729859ms)
  ✔ refuse une connexion sans session (401) (2.390524ms)
Connexion de Ada depuis 127.0.0.1
Connexion de Ada depuis 127.0.0.1
Connexion de Ada depuis 127.0.0.1
Connexion de Ada depuis 127.0.0.1
Connexion de Ada depuis 127.0.0.1
  ✔ accepte une session valide, et pas plus de cinq connexions (10.932215ms)
✔ poignée de main sécurisée (31.165938ms)
Déconnexion de Ada (code 1005)
Déconnexion de Ada (code 1005)
Déconnexion de Ada (code 1005)
Déconnexion de Ada (code 1005)
Déconnexion de Ada (code 1005)
ℹ tests 3
ℹ suites 1
ℹ pass 3
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 190.448883
```

Le deuxième test n’envoie pas de cookie mais une origine valide : c’est bien la session qui
est contrôlée, pas seulement l’origine. Le troisième vérifie la limite **et** le cas normal :
un test de sécurité qui ne vérifie que les refus passerait aussi avec un serveur qui refuse
tout.

## Pièges et idées reçues

- **« Personne d’autre que ma page n’ouvrira cette connexion. »** WebSocket n’est pas soumis
  à CORS : n’importe quelle page peut l’ouvrir, avec les cookies de l’utilisateur.
- **Vérifier l’origine avec `includes`, `startsWith` ou une expression régulière lâche** :
  une liste exacte, et refus si l’en-tête est absent.
- **Prendre l’auteur dans le message** : l’identité vient de la session, jamais du client.
- **Croire qu’un middleware Express protège la route WebSocket** : il ne s’exécute pas pour
  la poignée de main.
- **Mettre le jeton de session dans l’URL** : il finit dans les journaux. Cookie, premier
  message, ou ticket à usage unique.
- **Oublier que la connexion survit à la déconnexion** de l’utilisateur.
- **Aucune limite** : connexions, taille, débit. Un seul client peut saturer le serveur.
- **`ws://` en production**, ou une page HTTPS qui tente `ws://` : bloqué par le navigateur,
  et le cookie circulerait en clair.
- **`innerHTML` pour afficher un message** : XSS stockée diffusée à tous les connectés.
- **Journaliser les messages ou le cookie** « pour déboguer ».

## Exercices

### Exercice 1 — Relire un gestionnaire `upgrade`

Un assistant propose ce code. Trouve quatre problèmes de sécurité et corrige-les.

```js norun
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost');
  const origin = req.headers.origin ?? '';
  if (origin && !origin.includes('quartier.example.fr')) {
    socket.destroy();
    return;
  }
  const userName = url.searchParams.get('user');
  console.log(`Poignée de main ${req.url} cookies=${req.headers.cookie}`);
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req, { name: userName });
  });
});
```

:::solution

1. **Origine mal vérifiée** : `includes` accepte `https://quartier.example.fr.evil.com`, et
   une origine absente passe (`origin &&`). Correction : liste exacte, refus si absente.
2. **Identité choisie par le client** : `?user=Ada` dans l’URL suffit à se faire passer pour
   Ada. Correction : lire le cookie de session et retrouver la session côté serveur.
3. **Cookies dans les journaux** : la ligne `console.log` écrit le jeton de session (et
   l’URL complète, qui pourrait contenir des données). Correction : journaliser l’identité,
   l’adresse et l’origine, jamais le cookie.
4. **Aucune limite et aucun contrôle du chemin** : n’importe quel chemin est accepté, sans
   plafond de connexions. Correction : vérifier le chemin, limiter le nombre de connexions
   par personne, et créer le serveur avec `maxPayload`.

Refuser avec un vrai statut (`rejectUpgrade(socket, 403)`) plutôt qu’un `socket.destroy()`
muet facilite aussi le diagnostic. Version corrigée : le gestionnaire `upgrade` de
`src/chat.js` de cette leçon.

:::

### Exercice 2 — Régler le seau à jetons

La discussion reçoit des plaintes : quand quelqu’un colle une liste de courses de huit
lignes en huit messages rapides, les trois derniers sont refusés. On veut accepter une rafale
de 10 messages, mais pas plus de 30 messages par minute en moyenne. Quels paramètres
choisis-tu ? Vérifie avec l’horloge simulée.

:::solution

`capacity: 10` autorise la rafale ; 30 messages par minute font `refillPerSecond: 0.5`.

```js
function createTokenBucket({ capacity, refillPerSecond, now = Date.now }) {
  let tokens = capacity;
  let last = now();
  return {
    tryRemove() {
      const current = now();
      tokens = Math.min(capacity, tokens + ((current - last) / 1000) * refillPerSecond);
      last = current;
      if (tokens < 1) {
        return false;
      }
      tokens -= 1;
      return true;
    },
  };
}

let fakeNow = 0;
const bucket = createTokenBucket({ capacity: 10, refillPerSecond: 0.5, now: () => fakeNow });

let accepted = 0;
for (let i = 0; i < 8; i += 1) {
  if (bucket.tryRemove()) accepted += 1;
}
console.log('rafale de 8 :', accepted, 'acceptés');

// Ensuite, un message par seconde pendant une minute
accepted = 0;
for (let second = 1; second <= 60; second += 1) {
  fakeNow = second * 1000;
  if (bucket.tryRemove()) accepted += 1;
}
console.log('sur la minute suivante :', accepted, 'acceptés sur 60');
```

```text
rafale de 8 : 8 acceptés
sur la minute suivante : 32 acceptés sur 60
```

La rafale passe entièrement. Sur la minute suivante, 32 messages sont acceptés : les 2 jetons
restants de la rafale, puis 30 grâce au remplissage d’un demi-jeton par seconde. Le débit
moyen respecte la limite voulue.

:::

### Exercice 3 — Fermer les connexions à la déconnexion

Ajoute une route `POST /api/logout` qui supprime la session et **ferme toutes les connexions
WebSocket** de la personne avec le code `4001` et la raison `Session terminée`. Côté client,
une fermeture avec ce code ne doit pas déclencher de reconnexion. Décris les modifications.

:::solution

- Dans `sessions.js`, une fonction `deleteSession(token)` qui fait `sessions.delete(token)`.
- Dans `chat.js`, remplacer le compteur `connectionsByUser` par une `Map` `socketsByUser`,
  nom → `Set` de connexions (la taille du `Set` donne le compte pour la limite de cinq ; on
  ajoute `ws` à la connexion et on le retire à la fermeture), et faire renvoyer par
  `attachChat` l’objet `{ wss, closeUserConnections }` avec :

```js norun
function closeUserConnections(name) {
  for (const ws of socketsByUser.get(name) ?? []) {
    ws.close(4001, 'Session terminée');
  }
}
```

- Dans `server.js`, la route lit le cookie, retrouve la session, appelle
  `closeUserConnections(session.name)`, supprime la session, efface le cookie avec
  `res.clearCookie(SESSION_COOKIE, { path: '/' })` et répond `204`.
- Dans le client, au début de l’écouteur `close` :

```js norun
if (event.code === 4001) {
  status.textContent = 'session terminée : reconnecte-toi';
  loginForm.hidden = false;
  return; // pas de reconnexion
}
```

Essai avec un client `ws` connecté sous le nom d’Ada : la déconnexion répond `204` avec
`sid=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`, la connexion ouverte se ferme avec
`4001 Session terminée`, et une nouvelle poignée de main avec l’ancien cookie reçoit `401`.

Sans le test du code dans le client, celui-ci réessaierait indéfiniment : chaque poignée de
main serait refusée (`401`), ce que la page ne voit que comme un code `1006`. Les codes de `4000` à `4999` sont
libres pour l’application : c’est le bon endroit pour exprimer « ne te reconnecte pas ».

:::

## Récapitulatif

- Une connexion temps réel dure, contourne Express (WebSocket), emporte les cookies et
  n’est pas protégée par CORS : tous les contrôles se font à la poignée de main, côté
  serveur.
- Authentifie avec le **cookie de session** lu dans `upgrade` ; l’identité des messages vient
  de la session, jamais du client. Évite le jeton dans l’URL : premier message ou ticket à
  usage unique si le cookie est impossible.
- Vérifie l’en-tête **`Origin`** contre une liste exacte pour bloquer le détournement de
  WebSocket (CSWSH). `SameSite` aide mais ne couvre pas les pages du même site.
- Refuse proprement avec un statut HTTP (`401`, `403`, `429`) avant `handleUpgrade`.
- **Limite** : taille (`maxPayload`), connexions par personne, débit (seau à jetons), clients
  lents et connexions mortes.
- **`wss://`** en production, derrière un proxy inverse qui relaie `Upgrade` ; une page
  HTTPS ne peut pas ouvrir `ws://`.
- **`textContent`** pour afficher tout ce qui vient des autres utilisateurs.
- Journalise connexions, refus et dépassements, jamais les messages ni les jetons.
- SSE suit les mêmes règles, avec les outils HTTP habituels (middleware, `401`, CORS).
