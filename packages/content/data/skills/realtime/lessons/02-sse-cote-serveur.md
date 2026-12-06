---
title: Diffuser des Server-Sent Events avec Express
summary: Écrire un flux text/event-stream avec Express 5, diffuser des événements à plusieurs clients, permettre la reprise avec Last-Event-ID et nettoyer les connexions fermées.
durationMinutes: 60
sources:
  - title: WHATWG HTML — Server-sent events (format du flux)
    url: https://html.spec.whatwg.org/multipage/server-sent-events.html
  - title: MDN — Utiliser les évènements envoyés par le serveur
    url: https://developer.mozilla.org/fr/docs/Web/API/Server-sent_events
  - title: Node.js — Le module http (réponse, événement close)
    url: https://nodejs.org/api/http.html
---

## Une réponse qui reste ouverte

Jusqu’ici, chaque route Express se terminait par `res.json()`, `res.send()` ou
`res.end()` : la réponse part, l’échange est fini. Pour les Server-Sent Events, on fait
l’inverse : on envoie les en-têtes, puis on **garde la réponse ouverte** et on y écrit un
morceau de texte à chaque fois qu’il se passe quelque chose, avec `res.write()`.

Dans cette leçon, tu écris le côté serveur du **fil d’annonces** du quartier. Le navigateur
viendra à la leçon suivante ; pour l’instant, curl suffit pour tout observer.

## Le format `text/event-stream`

Le format est défini par la norme HTML du WHATWG. C’est du texte UTF-8, ligne par ligne :

- une ligne `champ: valeur` définit un champ de l’événement en cours ;
- une **ligne vide** termine l’événement et le déclenche chez le client ;
- une ligne qui commence par `:` est un **commentaire**, ignoré par le client.

Les champs reconnus :

| Champ | Rôle |
| --- | --- |
| `data` | Le contenu de l’événement. Plusieurs lignes `data` sont réunies, séparées par un saut de ligne |
| `event` | Le type de l’événement ; sans lui, le type est `message` |
| `id` | L’identifiant de l’événement ; le navigateur le renverra dans l’en-tête `Last-Event-ID` en cas de reconnexion |
| `retry` | Le délai de reconnexion, en millisecondes (chiffres uniquement) |

Tout autre nom de champ est ignoré. L’espace après les deux-points est facultatif :
`data:test` et `data: test` donnent la même valeur.

Le piège principal est le **saut de ligne dans les données**. Un saut de ligne brut termine
le champ ; deux sauts de ligne terminent l’événement. La norme accepte trois fins de ligne :
`\n`, `\r` et `\r\n`. Une fonction qui formate un événement doit donc découper le texte sur
chacune d’elles :

```js
// Transforme un événement en texte au format SSE
function formatEvent({ event, id, data }) {
  let frame = '';
  if (event !== undefined) frame += `event: ${event}\n`;
  if (id !== undefined) frame += `id: ${id}\n`;
  // Chaque ligne du texte devient une ligne « data: » : un saut de ligne
  // brut terminerait le champ, et une ligne vide terminerait l’événement
  for (const line of String(data).split(/\r\n|\r|\n/)) {
    frame += `data: ${line}\n`;
  }
  return `${frame}\n`; // la ligne vide finale déclenche l’événement
}

console.log(JSON.stringify(formatEvent({ data: 'Bonjour' })));
console.log(formatEvent({ event: 'alert', id: 42, data: 'Coupure d’eau\nrue des Lilas' }));
console.log(formatEvent({ id: 43, data: JSON.stringify({ text: 'Ligne 1\nLigne 2' }) }));
```

```text
"data: Bonjour\n\n"
event: alert
id: 42
data: Coupure d’eau
data: rue des Lilas


id: 43
data: {"text":"Ligne 1\nLigne 2"}


```

`console.log` ajoute son propre saut de ligne après la ligne vide de chaque événement, d’où
les deux lignes vides affichées. Le dernier cas montre l’astuce la plus courante :
**envoyer du JSON**. `JSON.stringify` remplace les sauts de ligne du texte par la séquence
`\n` (une barre oblique inverse suivie de `n`), si bien que tout tient sur une seule ligne
`data`. Le client n’a plus qu’à appeler `JSON.parse`.

## Un premier flux : l’horloge

Crée un dossier `fil-du-quartier` et installe Express 5 :

```bash
npm init -y
npm pkg set type=module
npm install express@5
```

```js
// clock.js — un premier flux SSE
import express from 'express';

const app = express();

app.get('/clock', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
  });
  res.flushHeaders(); // envoie le statut et les en-têtes tout de suite

  let count = 0;
  const timer = setInterval(() => {
    count += 1;
    res.write(`data: tic ${count} à ${new Date().toLocaleTimeString('fr-FR')}\n\n`);
  }, 1000);

  req.on('close', () => {
    clearInterval(timer);
    console.log(`Client parti après ${count} événement(s)`);
  });
});

app.listen(3000, () => console.log('Horloge SSE sur http://localhost:3000/clock'));
```

Lance `node clock.js`, puis dans un autre terminal :

```bash
curl -N -i http://localhost:3000/clock
```

L’option `-N` (`--no-buffer`) demande à curl d’afficher chaque morceau dès qu’il arrive.
Après trois secondes, arrête curl avec Ctrl+C. Sortie obtenue :

```text
HTTP/1.1 200 OK
X-Powered-By: Express
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache
Date: Sun, 06 Dec 2026 11:33:38 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

data: tic 1 à 11:33:39

data: tic 2 à 11:33:40

data: tic 3 à 11:33:41

```

Et dans le terminal du serveur, au moment du Ctrl+C :

```text
Horloge SSE sur http://localhost:3000/clock
Client parti après 3 événement(s)
```

Décortiquons chaque élément.

### Les en-têtes

- **`Content-Type: text/event-stream`** est obligatoire : le navigateur refuse un flux d’un
  autre type. Express ajoute `charset=utf-8`, ce qui est cohérent avec la norme (le flux est
  toujours décodé en UTF-8).
- **`Cache-Control: no-cache`** empêche un cache intermédiaire de garder ou de rejouer la
  réponse.
- **`res.flushHeaders()`** envoie la ligne de statut et les en-têtes immédiatement. Sans lui,
  ils ne partiraient qu’avec le premier `res.write()`, et le client ne saurait pas tout de
  suite que la connexion est établie.
- **`Transfer-Encoding: chunked`** est ajouté par Node.js : la longueur totale de la réponse
  est inconnue, elle est donc envoyée en morceaux successifs.
- **`Connection: keep-alive`** est ajouté automatiquement en HTTP/1.1. Tu verras des
  exemples qui l’écrivent à la main : c’est inutile ici, et cet en-tête est même interdit en
  HTTP/2. Le `Keep-Alive: timeout=5` ne concerne que l’attente **entre deux requêtes** sur la
  même connexion : notre réponse, elle, peut rester ouverte des heures (un essai avec
  8 secondes de silence a fonctionné sans coupure).

### `res.write()` et non `res.send()`

`res.write()` envoie un morceau et laisse la réponse ouverte. `res.send()`, `res.json()` et
`res.end()` **terminent** la réponse : après eux, plus rien ne peut être écrit. Dans une
route SSE, on n’appelle `res.end()` que pour fermer volontairement le flux.

### `req.on('close')` : le client est parti

En Node.js, l’objet `req` émet `close` quand l’échange est terminé. Pour un flux SSE, dont
la réponse ne se termine jamais d’elle-même, cela signifie : **le client a fermé la
connexion** (onglet fermé, `EventSource` fermé, réseau coupé, curl arrêté). Le délai
avant l’événement dépend de la manière dont la connexion tombe : immédiat pour un onglet
fermé, parfois bien plus long pour un réseau coupé brutalement. Les commentaires de maintien
présentés plus bas aident à le détecter.

C’est **le** réflexe à prendre : tout ce que la route a créé pour ce client (minuteur,
abonnement, entrée dans une liste) doit être libéré dans ce gestionnaire. Sans
`clearInterval`, le minuteur continuerait à écrire dans une réponse détruite. Aucune
erreur ne s’affiche : un essai montre simplement que `res.write()` renvoie `false` et que
`res.destroyed` vaut `true`. La fuite est silencieuse, et chaque visite en ajoute une.

## Diffuser à plusieurs clients

Pour le fil d’annonces, le serveur garde la liste des réponses ouvertes dans un `Set`.
Publier une annonce, c’est écrire le même événement dans chacune.

```js
// server.js — le fil d’annonces du quartier, diffusé en SSE
import path from 'node:path';
import express from 'express';

const app = express();
app.use(express.json());
app.use(express.static(path.join(import.meta.dirname, 'public')));

const clients = new Set(); // une réponse SSE ouverte par navigateur connecté
const history = []; // les dernières annonces, pour les rejouer après une coupure
const HISTORY_SIZE = 50;
let lastId = 0;

// Met un événement au format SSE : champs event et id, données en JSON
function formatEvent({ id, event, data }) {
  return `event: ${event}\nid: ${id}\ndata: ${JSON.stringify(data)}\n\n`;
}

function broadcast(event) {
  const frame = formatEvent(event);
  for (const res of clients) {
    res.write(frame);
  }
}

app.get('/api/announcements/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
  });
  res.flushHeaders();
  res.write('retry: 5000\n\n'); // en cas de coupure, réessayer après 5 secondes

  // Reprise après coupure : le navigateur renvoie le dernier id reçu
  const lastEventId = Number(req.get('Last-Event-ID'));
  if (Number.isInteger(lastEventId)) {
    const missed = history.filter((event) => event.id > lastEventId);
    for (const event of missed) {
      res.write(formatEvent(event));
    }
    console.log(`Reprise après l’id ${lastEventId} : ${missed.length} annonce(s) rejouée(s)`);
  }

  clients.add(res);
  console.log(`Connexion ouverte, clients : ${clients.size}`);

  req.on('close', () => {
    clients.delete(res);
    console.log(`Connexion fermée, clients : ${clients.size}`);
  });
});

app.post('/api/announcements', (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (text === '' || text.length > 280) {
    res.status(400).json({ error: 'Le texte doit contenir entre 1 et 280 caractères' });
    return;
  }
  lastId += 1;
  const event = {
    id: lastId,
    event: req.body.urgent === true ? 'alert' : 'announcement',
    data: { id: lastId, text, at: new Date().toISOString() },
  };
  history.push(event);
  if (history.length > HISTORY_SIZE) {
    history.shift();
  }
  broadcast(event);
  res.status(201).json(event.data);
});

// Un commentaire toutes les 15 secondes garde les connexions actives
setInterval(() => {
  for (const res of clients) {
    res.write(': keep-alive\n\n');
  }
}, 15_000);

app.listen(3000, () => console.log('Fil du quartier sur http://localhost:3000'));
```

Crée aussi un dossier `public` vide (la page viendra à la leçon suivante), puis lance
`node server.js`. Dans un deuxième terminal, ouvre le flux :

```bash
curl -N http://localhost:3000/api/announcements/stream
```

Dans un troisième terminal, publie deux annonces et une annonce invalide :

```bash
curl -s -w '\n' --json '{"text":"Marché de Noël samedi, place des Tilleuls"}' http://localhost:3000/api/announcements
curl -s -w '\n' --json '{"text":"Coupure d’eau rue des Lilas de 9 h à 12 h","urgent":true}' http://localhost:3000/api/announcements
curl -s -w '\n' --json '{"text":"   "}' http://localhost:3000/api/announcements
```

```text
{"id":1,"text":"Marché de Noël samedi, place des Tilleuls","at":"2026-12-06T11:34:26.310Z"}
{"id":2,"text":"Coupure d’eau rue des Lilas de 9 h à 12 h","at":"2026-12-06T11:34:26.322Z"}
{"error":"Le texte doit contenir entre 1 et 280 caractères"}
```

Le deuxième terminal, celui du flux, affiche au fur et à mesure (et un commentaire
`: keep-alive` au bout de 15 secondes) :

```text
retry: 5000

event: announcement
id: 1
data: {"id":1,"text":"Marché de Noël samedi, place des Tilleuls","at":"2026-12-06T11:34:26.310Z"}

event: alert
id: 2
data: {"id":2,"text":"Coupure d’eau rue des Lilas de 9 h à 12 h","at":"2026-12-06T11:34:26.322Z"}

: keep-alive

```

Ce qu’il faut comprendre :

- **`clients`** contient des objets `res`. Une réponse Express est un flux inscriptible : on
  peut y écrire tant qu’elle n’est pas terminée. C’est la même idée que l’ensemble `waiting`
  de l’interrogation longue, mais on ne termine jamais la réponse.
- **Le type d’événement** (`announcement` ou `alert`) permettra au navigateur de traiter les
  alertes différemment. Le texte reste dans le JSON, donc protégé des sauts de ligne.
- **La validation** de la route `POST` est la même que pour n’importe quelle API : tout ce
  qui sera diffusé à tous doit être vérifié avant. Ici, n’importe qui peut publier ; la
  leçon 6 ajoutera l’authentification.
- **La diffusion est synchrone** : `broadcast` écrit dans chaque réponse puis rend la main.
  `res.write()` ne bloque pas, il confie les données au système.

## Reprendre après une coupure : `id` et `Last-Event-ID`

Chaque annonce porte un champ `id`. Le navigateur retient le dernier identifiant reçu ; s’il
doit se reconnecter, il l’envoie dans l’en-tête **`Last-Event-ID`** de sa nouvelle requête.
Le serveur peut alors renvoyer ce que le client a manqué. Tu peux simuler une reconnexion
avec curl en envoyant toi-même l’en-tête :

```bash
curl -N -H 'Last-Event-ID: 1' http://localhost:3000/api/announcements/stream
```

```text
retry: 5000

event: alert
id: 2
data: {"id":2,"text":"Coupure d’eau rue des Lilas de 9 h à 12 h","at":"2026-12-06T11:34:26.322Z"}

```

Le serveur affiche :

```text
Reprise après l’id 1 : 1 annonce(s) rejouée(s)
Connexion ouverte, clients : 2
```

Quelques détails importants :

- un en-tête est **une donnée du client** : `Number(req.get('Last-Event-ID'))` donne `NaN`
  pour une valeur absente ou fantaisiste, et `Number.isInteger` écarte ce cas ;
- l’historique est **borné** (50 annonces) : un client absent trop longtemps ne recevra que
  les 50 dernières. C’est un choix à assumer, ou à compléter par un rechargement complet ;
- les identifiants doivent rester **valables d’un redémarrage à l’autre**. Ici, `lastId` et
  `history` vivent en mémoire : après un redémarrage, le serveur repart de 0 et un client qui
  envoie `Last-Event-ID: 2` ne reçoit rien. Dans un vrai projet, les annonces sont en base de
  données et leur clé primaire sert d’identifiant ;
- un événement **sans** champ `id` ne modifie pas le dernier identifiant retenu par le
  navigateur. C’est utile pour les événements éphémères (un compteur de personnes
  connectées, par exemple) qu’il serait absurde de rejouer.

## Le délai de reconnexion : `retry`

La première chose écrite dans le flux est `retry: 5000`. Elle fixe à 5 secondes le délai que
le navigateur attendra avant de se reconnecter. Sans ce champ, le délai est choisi par le
navigateur : la norme lui laisse ce choix et suggère « quelques secondes » (dans nos essais
avec Chromium, environ 3 secondes, une observation qui peut changer d’une version à
l’autre). Un délai plus long soulage le serveur au redémarrage, quand tous les clients
reviennent en même temps.

## Garder la connexion en vie : les commentaires

Une connexion qui ne transporte rien pendant longtemps risque d’être coupée par un
intermédiaire. La norme HTML le dit explicitement : certains proxys ferment les connexions
HTTP après un court délai d’inactivité, et elle conseille d’envoyer une ligne de commentaire
**toutes les 15 secondes environ**. C’est le rôle du `setInterval` de fin de fichier :

```text
: keep-alive

```

Le navigateur ignore ce commentaire, mais il fait passer des octets sur la connexion. Effet
secondaire utile : si le client a disparu sans prévenir, l’écriture finit par échouer et
`req` émet `close`, ce qui nettoie la liste.

:::warning[Les intermédiaires qui mettent en tampon]
SSE ne marche que si chaque `res.write()` arrive tout de suite au navigateur. Deux
intermédiaires classiques peuvent garder les morceaux en tampon et les livrer en retard,
par paquets :

- un middleware de **compression** placé devant la route : il attend d’avoir assez de
  données pour compresser. Exclus la route du flux de la compression ;
- un **proxy inverse** : Nginx, par exemple, met en tampon les réponses par défaut
  (directive `proxy_buffering`) ; d’après sa documentation, l’en-tête de réponse
  `X-Accel-Buffering: no` désactive ce tampon pour une réponse donnée.

Le symptôme est toujours le même : « ça marche en local avec curl, mais en production les
annonces arrivent par paquets, ou seulement quand la connexion se ferme ».
:::

## Fermer le flux côté serveur

Il y a deux situations très différentes :

- **`res.end()`** termine la réponse. Pour le navigateur, c’est une connexion perdue : il
  **se reconnecte** après le délai `retry`, avec `Last-Event-ID`. Un essai avec Chromium sur
  une route qui envoie un événement puis appelle `res.end()` montre, avec `retry: 1000`,
  une nouvelle requête environ toutes les secondes, chacune avec l’en-tête `Last-Event-ID`
  du dernier événement reçu. Utile pour forcer une reconnexion (avant un redémarrage, par
  exemple), inutile pour se débarrasser d’un client.
- **Répondre autre chose qu’un `200` en `text/event-stream`** à une (re)connexion arrête
  définitivement le client. La norme cite le statut `204 No Content` comme moyen de dire
  « ne te reconnecte plus » ; un `401`, un `500` ou une réponse JSON ont le même effet :
  l’`EventSource` passe à l’état fermé et ne réessaie plus.

## Un client trop lent : la contre-pression

`res.write()` renvoie un booléen. `false` signifie que le tampon interne de la réponse a
dépassé son seuil : les données sont gardées en mémoire en attendant que le réseau les
emporte. Pour un client normal, cela n’arrive presque jamais avec de petits événements. Mais
un client sur une connexion très lente, ou un programme qui ouvre le flux sans jamais le
lire, fait grossir ce tampon à chaque diffusion.

Dans un essai avec un client qui ne lit rien, `res.write()` a renvoyé `false` dès la
quatrième écriture d’environ 16 Kio, et la propriété `res.writableLength` (les octets en
attente) dépassait 3 Mio après 200 écritures. Pour un flux de diffusion, la parade la plus
simple est de couper un client qui ne suit plus : il se reconnectera et recevra ce qu’il a
manqué grâce à `Last-Event-ID`.

```js norun
const MAX_PENDING_BYTES = 1024 * 1024; // 1 Mio en attente : le client ne suit plus

function broadcast(event) {
  const frame = formatEvent(event);
  for (const res of clients) {
    if (res.writableLength > MAX_PENDING_BYTES) {
      res.destroy(); // req émettra close : le nettoyage habituel s’applique
      continue;
    }
    res.write(frame);
  }
}
```

La notion porte un nom : la **contre-pression** (*backpressure*), le moyen pour le
destinataire lent de freiner l’émetteur. Tu la retrouveras avec WebSocket.

## Pièges courants

- **Oublier `req.on('close')`** : minuteurs et réponses mortes s’accumulent, sans aucune
  erreur visible.
- **`res.send()` ou `res.json()` dans une route SSE** : la réponse est terminée, le navigateur
  se reconnecte en boucle.
- **Un saut de ligne brut dans `data`** : ``res.write(`data: ${text}\n\n`)`` avec un texte sur
  deux lignes. La deuxième ligne devient un « champ » inconnu, ignoré : dans un essai avec
  Chromium, `data: Ligne A` suivi de `Ligne B` n’a livré que `"Ligne A"`. Envoie du JSON ou
  découpe en plusieurs lignes `data`.
- **Oublier la ligne vide finale** : l’événement n’est jamais déclenché.
- **Un mauvais `Content-Type`** (oubli de `res.set`, ou `res.json` par erreur) : le
  navigateur abandonne sans réessayer.
- **Des identifiants qui repartent de 0** au redémarrage : la reprise par `Last-Event-ID`
  renvoie n’importe quoi.
- **Faire confiance à `Last-Event-ID`** : c’est une donnée du client comme une autre,
  à valider.

## Exercices

### Exercice 1 — Lire un flux

Le serveur envoie exactement ce texte. Pour chaque événement déclenché chez le client,
donne son type, ses données et le dernier identifiant connu.

```text
: bienvenue

data: Bonjour

event: alert
id: 10
data: Ligne 1
data: Ligne 2

data:Sans espace
retry: abc

event: presence
data: {"count":3}
```

:::solution

1. Le commentaire `: bienvenue` ne déclenche rien.
2. Type `message` (pas de champ `event`), données `"Bonjour"`, pas encore d’identifiant.
3. Type `alert`, données `"Ligne 1\nLigne 2"` (les deux lignes `data` sont réunies avec un
   saut de ligne), dernier identifiant `10`.
4. Type `message`, données `"Sans espace"` (l’espace après les deux-points est facultatif).
   La ligne `retry: abc` est ignorée car sa valeur ne contient pas que des chiffres. Le
   dernier identifiant reste `10` : un événement sans `id` ne le change pas.
5. Le dernier bloc `presence` **n’est pas déclenché** : il n’est pas suivi d’une ligne vide.
   La norme précise qu’un événement incomplet en fin de flux est abandonné.

:::

### Exercice 2 — Le nombre de personnes connectées

Ajoute au fil d’annonces un événement `presence` qui donne à tous les clients le nombre de
personnes connectées, à chaque connexion et à chaque déconnexion. Cet événement ne doit pas
avoir d’identifiant. Pourquoi ?

:::solution

```js norun
// Événement éphémère : pas d’id, pour ne pas modifier le dernier id connu du client
function broadcastPresence() {
  const frame = `event: presence\ndata: ${JSON.stringify({ count: clients.size })}\n\n`;
  for (const res of clients) {
    res.write(frame);
  }
}
```

On l’appelle juste après `clients.add(res)` et juste après `clients.delete(res)` dans le
gestionnaire `close`. Avec deux terminaux curl, le premier affiche :

```text
retry: 5000

event: presence
data: {"count":1}

event: presence
data: {"count":2}

event: presence
data: {"count":1}

```

Le nombre de connectés n’a de sens qu’à l’instant présent. Avec un `id`, il deviendrait le
dernier identifiant connu du navigateur : à la reconnexion, `Last-Event-ID` vaudrait un
numéro qui ne correspond à aucune annonce, et la reprise du fil serait faussée.

:::

### Exercice 3 — Trouver la fuite

Cette route, proposée par un assistant, fonctionne au premier essai. Explique pourquoi la
mémoire du serveur augmente au fil de la journée, et corrige-la.

```js norun
const subscribers = [];

app.get('/api/weather/stream', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  subscribers.push(res);
  const timer = setInterval(() => {
    res.write(`data: ${JSON.stringify(readSensor())}\n\n`);
  }, 2000);
});
```

:::solution

À chaque visite, un minuteur et une réponse sont ajoutés, mais rien n’est jamais retiré :
quand l’onglet se ferme, le minuteur continue d’écrire toutes les 2 secondes dans une réponse
détruite (`res.write` renvoie `false`, sans erreur visible) et `subscribers` garde la
réponse pour toujours.

```js norun
const subscribers = new Set();

app.get('/api/weather/stream', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  res.flushHeaders();
  subscribers.add(res);
  const timer = setInterval(() => {
    res.write(`data: ${JSON.stringify(readSensor())}\n\n`);
  }, 2000);

  req.on('close', () => {
    clearInterval(timer);
    subscribers.delete(res);
  });
});
```

Un `Set` rend la suppression simple. On a aussi ajouté `Cache-Control: no-cache`. Si la
même mesure est envoyée à tout le monde, un seul minuteur global qui diffuse à tous les
abonnés serait encore plus économe qu’un minuteur par client.

:::

## Récapitulatif

- Un flux SSE est une réponse `200` de type `text/event-stream`, avec
  `Cache-Control: no-cache`, envoyée avec `res.flushHeaders()` puis des `res.write()`.
- Un événement : des lignes `champ: valeur` (`data`, `event`, `id`, `retry`) terminées par une
  ligne vide. Une ligne qui commence par `:` est un commentaire.
- Envoie du JSON dans `data` pour ne jamais avoir de saut de ligne brut.
- Garde les réponses ouvertes dans un `Set` et diffuse en écrivant dans chacune.
- Nettoie tout dans `req.on('close')` : minuteurs, abonnements, entrées de liste.
- `id` + `Last-Event-ID` permettent de rejouer ce qui a été manqué, à condition que les
  identifiants soient stables et l’historique conservé.
- Un commentaire toutes les 15 secondes protège des coupures d’inactivité ; méfie-toi de la
  compression et des proxys qui mettent en tampon.
- `res.end()` provoque une reconnexion ; une réponse `204` (ou toute réponse non `200`)
  l’arrête définitivement.
- Un client qui ne suit plus fait grossir `res.writableLength` : coupe-le plutôt que de
  remplir la mémoire.
