---
title: Recevoir les événements avec EventSource
summary: Écouter un flux SSE dans le navigateur, comprendre la reconnexion automatique, les erreurs définitives, les cookies et la limite de connexions.
durationMinutes: 50
sources:
  - title: MDN — EventSource
    url: https://developer.mozilla.org/fr/docs/Web/API/EventSource
  - title: MDN — Utiliser les évènements envoyés par le serveur
    url: https://developer.mozilla.org/fr/docs/Web/API/Server-sent_events
  - title: WHATWG HTML — Server-sent events (modèle de traitement)
    url: https://html.spec.whatwg.org/multipage/server-sent-events.html
---

## Le navigateur fait le reste

Le serveur de la leçon précédente diffuse ses annonces. Côté navigateur, il n’est pas
question de lire le flux à la main : l’interface **`EventSource`** ouvre la requête, découpe
le texte en événements, déclenche un événement JavaScript pour chacun et **se reconnecte
toute seule** si la connexion tombe. Il te reste à écrire quelques écouteurs.

Cette leçon complète le fil d’annonces avec sa page, puis fait exprès de tout casser pour
voir comment `EventSource` réagit.

## La page du fil d’annonces

Dans le dossier `public` du projet de la leçon 2 :

```html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <title>Le fil du quartier</title>
    <link rel="stylesheet" href="/style.css">
    <script type="module" src="/app.js"></script>
  </head>
  <body>
    <h1>Le fil du quartier</h1>
    <p>État : <span id="status" role="status">connexion…</span></p>
    <ul id="announcements"></ul>
  </body>
</html>
```

```css
.alert { font-weight: bold; color: #b00020; }
```

```js
// app.js — reçoit le fil d’annonces avec EventSource
const list = document.querySelector('#announcements');
const status = document.querySelector('#status');

const source = new EventSource('/api/announcements/stream');

function show(announcement, isAlert) {
  const item = document.createElement('li');
  const time = new Date(announcement.at).toLocaleTimeString('fr-FR');
  item.textContent = `${time} — ${announcement.text}`; // texte, jamais innerHTML
  if (isAlert) {
    item.classList.add('alert');
  }
  list.prepend(item);
}

source.addEventListener('open', () => {
  status.textContent = 'connecté';
});

source.addEventListener('announcement', (event) => {
  show(JSON.parse(event.data), false);
});

source.addEventListener('alert', (event) => {
  show(JSON.parse(event.data), true);
});

source.addEventListener('error', () => {
  if (source.readyState === EventSource.CONNECTING) {
    status.textContent = 'connexion perdue, nouvelle tentative…';
  } else {
    status.textContent = 'connexion fermée';
  }
});
```

Lance `node server.js`, ouvre `http://localhost:3000` dans deux fenêtres, puis publie avec
curl comme à la leçon précédente. Les annonces apparaissent dans les deux fenêtres, la plus
récente en haut, l’alerte en gras et en rouge. Dans un essai automatisé avec Chromium, après
deux publications, la liste contenait :

```text
11:35:11 — Coupure d’eau rue des Lilas de 9 h à 12 h   (classe alert)
11:35:11 — Marché de Noël samedi, place des Tilleuls
```

Dans les outils de développement, onglet **Réseau**, la requête vers
`/api/announcements/stream` reste « en attente » : c’est normal, la réponse ne se termine
jamais. Dans Chrome, le détail de cette requête comporte un onglet qui liste chaque événement
reçu, avec son type, son identifiant et ses données (il s’intitule **EventStream** au moment
de la rédaction ; le libellé peut changer d’une version à l’autre).

## L’interface `EventSource`

### Le constructeur

`new EventSource(url)` ouvre immédiatement une requête `GET` vers l’URL. Une URL relative est
résolue par rapport à la page. Un second argument facultatif, `{ withCredentials: true }`,
sert pour les flux d’une autre origine (voir plus bas). C’est tout : **tu ne peux ni choisir
la méthode, ni ajouter d’en-têtes** (pas d’en-tête `Authorization`, par exemple), ni envoyer
de corps. L’authentification passe donc par les cookies, qui sont envoyés automatiquement.

### Les événements

| Événement | Quand ? |
| --- | --- |
| `open` | La connexion est établie (réponse `200` de type `text/event-stream`) |
| `message` | Un événement **sans** champ `event:` est arrivé |
| un nom choisi par le serveur | Un événement avec `event: ce-nom` est arrivé |
| `error` | La connexion a échoué ou s’est interrompue |

Le piège classique concerne `onmessage` : il ne reçoit **que** les événements de type
`message`. Dans un essai avec Chromium, sur un flux contenant un événement sans type et un
événement `event: alert`, un écouteur `onmessage` seul n’a reçu que le premier. Pour les
événements nommés, il faut `addEventListener('alert', …)`.

L’objet reçu par l’écouteur est un `MessageEvent` :

- `event.data` : les données, **toujours une chaîne** (d’où le `JSON.parse`) ;
- `event.lastEventId` : le dernier identifiant reçu dans ce flux ;
- `event.type` : `message` ou le nom choisi par le serveur.

### `readyState`

| Valeur | Constante | Signification |
| --- | --- | --- |
| `0` | `EventSource.CONNECTING` | Connexion ou reconnexion en cours |
| `1` | `EventSource.OPEN` | Connecté, les événements arrivent |
| `2` | `EventSource.CLOSED` | Fermé pour de bon : plus aucune tentative |

L’événement `error` ne dit pas ce qui s’est passé : pas de code de statut, pas de message.
C’est `readyState`, lu dans l’écouteur, qui distingue « je réessaie » (`CONNECTING`) de
« j’abandonne » (`CLOSED`). C’est exactement ce que fait l’écouteur `error` de `app.js`.

### `close()`

`source.close()` ferme la connexion et passe `readyState` à `CLOSED` : plus aucune
reconnexion. Côté serveur, `req` émet `close` et le client est retiré de la liste. On
l’appelle quand l’utilisateur se déconnecte, ou quand la partie de la page qui écoute
disparaît. À la fermeture de l’onglet, le navigateur ferme les connexions tout seul.

## La reconnexion automatique, observée

Garde la page ouverte, publie deux annonces, puis **arrête le serveur** avec Ctrl+C. Attends
quelques secondes et relance-le. Voici le journal d’un essai automatisé avec Chromium (temps
écoulé en millisecondes depuis l’ouverture du flux ; commentaires ajoutés à droite) :

```text
open 3                       connexion établie (3 ms)
announcement lastEventId=1   une annonce reçue
error readyState=0 651       serveur arrêté : connexion perdue, on réessaie
error readyState=0 5653      nouvel essai 5 s plus tard (retry: 5000) : serveur absent
error readyState=0 10655     encore 5 s plus tard : toujours absent
open 15669                   serveur relancé : reconnexion réussie
```

La console de Chromium signale aussi, au moment de l’arrêt,
`net::ERR_INCOMPLETE_CHUNKED_ENCODING` : la réponse s’est interrompue sans sa fin normale.
Pendant toute la panne, `readyState` reste à `0` (`CONNECTING`) et le navigateur réessaie au
rythme fixé par `retry`. L’état affiché à l’utilisateur passe de « connecté » à « connexion
perdue, nouvelle tentative… », puis revient à « connecté ».

Le terminal du serveur relancé affiche :

```text
Fil du quartier sur http://localhost:3000
Reprise après l’id 1 : 0 annonce(s) rejouée(s)
Connexion ouverte, clients : 1
```

Le navigateur a bien envoyé `Last-Event-ID: 1`, mais le serveur, qui garde tout en mémoire,
a perdu son historique en redémarrant : il n’a rien à rejouer, et sa prochaine annonce
portera de nouveau l’identifiant 1. C’est la démonstration concrète du piège signalé à la
leçon 2 : la reprise n’a de valeur que si les identifiants et l’historique survivent au
redémarrage, donc s’ils sont en base de données.

:::note[Une reconnexion n’est pas un nouvel EventSource]
`Last-Event-ID` n’est envoyé que lors des **reconnexions automatiques** d’un même objet
`EventSource`. Un essai le confirme : après `source.close()` puis
`new EventSource(…)` sur la même URL, le serveur n’a reçu aucun en-tête `Last-Event-ID`. Si
ton code recrée l’objet, c’est à lui de transmettre le dernier identifiant, par exemple dans
l’URL (exercice 3).
:::

## Les erreurs définitives

Toutes les erreurs ne déclenchent pas de reconnexion. La norme est précise : si la réponse
n’a pas le statut `200`, ou pas le type `text/event-stream`, la connexion **échoue** et le
navigateur abandonne. Résumé d’un essai avec Chromium sur quatre routes :

```text
route qui répond 401 (JSON)            error readyState=2
route qui répond 204 sans contenu      error readyState=2
route qui répond 500                   error readyState=2
route qui répond 200 en JSON           error readyState=2
```

Dans les quatre cas, une seule requête, un seul `error`, et `readyState` à `2` (`CLOSED`) :
plus aucune tentative. C’est voulu : un serveur qui répond `401` dit « tu n’as pas le droit »,
réessayer toutes les trois secondes ne changerait rien. Conséquences pratiques :

- si ton flux exige d’être connecté et que la session expire, le client s’arrête. À toi de
  le détecter (`readyState === EventSource.CLOSED` dans l’écouteur `error`) et de proposer
  de se reconnecter ;
- une **coupure réseau** ou un serveur **arrêté** déclenchent, eux, des reconnexions ;
- pour arrêter volontairement un client, le serveur peut répondre `204` à sa prochaine
  tentative.

## Cookies et autres origines

### Même origine

Si la page et le flux ont la même origine (même schéma, même hôte, même port), les cookies
du site partent automatiquement avec la requête de l’`EventSource`, comme pour un `fetch`. Le
cookie de session suffit donc à authentifier un flux : la leçon 6 s’en servira.

### Autre origine

Si le flux est servi par une autre origine (une API sur `api.example.fr`, la page sur
`www.example.fr`), la requête est soumise à **CORS**. Résumé d’un essai avec une page sur
`http://localhost:3205` et un flux sur `http://localhost:3206` :

```text
sans en-tête CORS                                         error readyState=2
Access-Control-Allow-Origin: http://localhost:3205        message reçu (sans cookie)
idem, avec { withCredentials: true }                       error readyState=2
idem, avec Access-Control-Allow-Credentials: true          message reçu (cookie envoyé)
```

Pour un flux authentifié sur une autre origine, il faut donc les deux côtés :

```js norun
// Navigateur
const source = new EventSource('https://api.example.fr/events', { withCredentials: true });
```

```js norun
// Serveur : une origine précise, jamais *, et l’autorisation des cookies
res.set({
  'Access-Control-Allow-Origin': 'https://www.example.fr',
  'Access-Control-Allow-Credentials': 'true',
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
});
```

Remarque le troisième essai : avec `withCredentials`, le cookie **est parti** et le serveur
l’a reçu, mais le navigateur a refusé de livrer la réponse à la page faute de
`Access-Control-Allow-Credentials`. CORS protège la lecture, pas l’arrivée de la requête :
un flux ne doit jamais avoir d’effet de bord à l’ouverture.

## La limite des connexions, en pratique

Tu as vu à la leçon 1 qu’en HTTP/1.1, un navigateur n’ouvre que six connexions simultanées
par domaine, tous onglets confondus, et qu’un flux SSE en occupe une en permanence. Avec
trois onglets ouverts sur une page qui ouvre deux flux, la limite est atteinte : le reste du
site ne se charge plus. Les parades :

1. **Un seul flux par page.** Fais passer annonces, alertes et compteur de présence dans le
   même flux, avec des types d’événements différents, plutôt qu’un `EventSource` par sujet.
2. **HTTP/2 en production.** Derrière un proxy inverse en HTTPS (Caddy, Nginx), tous les
   flux partagent une connexion et la limite ne se pose plus de la même façon.
3. **Fermer le flux d’un onglet caché**, et le rouvrir quand l’onglet redevient visible
   (exercice 3). L’onglet ne reçoit rien pendant qu’il est caché, mais rattrape son retard en
   revenant.

## Observer un flux depuis Node.js

Node.js 24 ne fournit pas d’`EventSource` par défaut (seulement une version expérimentale,
activée par l’option `--experimental-eventsource`), mais `fetch` suffit pour lire le flux
brut, ce qui aide à déboguer ou à écrire un test :

```js
// watch.js — affiche le flux brut depuis Node.js, sans navigateur
const response = await fetch('http://localhost:3000/api/announcements/stream');
console.log(response.status, response.headers.get('content-type'));

const decoder = new TextDecoder();
for await (const chunk of response.body) {
  process.stdout.write(decoder.decode(chunk, { stream: true }));
}
```

Avec le serveur lancé, `node watch.js`, puis une publication :

```text
200 text/event-stream; charset=utf-8
retry: 5000

event: announcement
id: 1
data: {"id":1,"text":"Fête des voisins vendredi","at":"2026-12-06T11:50:59.337Z"}

```

`response.body` est un flux de morceaux d’octets ; `TextDecoder` les convertit en texte.
L’option `{ stream: true }` évite de couper en deux un caractère accentué dont les octets
seraient répartis sur deux morceaux. Attention : un morceau ne correspond pas forcément à un
événement. Pour analyser les événements, il faut accumuler le texte et le découper sur les
lignes vides.

## Pièges courants

- **Tout écouter avec `onmessage`** : les événements nommés (`event: alert`) n’y arrivent
  jamais.
- **Oublier `JSON.parse`** : `event.data` est une chaîne, même si elle contient du JSON.
- **Afficher avec `innerHTML`** : une annonce reste une donnée venue du serveur, donc
  potentiellement d’un utilisateur. `textContent` crée du texte, jamais des balises.
- **Croire que `error` signifie « fini »** : la plupart du temps, le navigateur réessaie.
  Lis `readyState`.
- **Croire que le navigateur réessaie toujours** : après un `401`, un `500` ou un mauvais
  `Content-Type`, il abandonne pour de bon.
- **Recréer l’`EventSource` à chaque `error`** : tu doubles les connexions et tu perds
  `Last-Event-ID`. Laisse la reconnexion automatique faire son travail.
- **Mettre un jeton dans l’URL** faute de pouvoir ajouter un en-tête : l’URL finit dans les
  journaux du serveur et des proxys. Préfère le cookie de session (leçon 6).

## Exercices

### Exercice 1 — Prévoir le comportement

Pour chaque situation, donne la valeur de `readyState` après l’événement `error`, et dis si
le navigateur réessaiera :

1. le serveur redémarre pour une mise à jour ;
2. la session a expiré et la route répond `401` ;
3. le Wi-Fi du portable coupe pendant une minute ;
4. un middleware placé avant la route renvoie la page d’erreur HTML d’Express (statut 404) ;
5. le serveur appelle `res.end()` après chaque annonce.

:::solution

1. `0` (`CONNECTING`) : connexion perdue, le navigateur réessaie après le délai `retry`
   jusqu’à ce que le serveur réponde.
2. `2` (`CLOSED`) : statut autre que `200`, abandon définitif. La page doit proposer de se
   reconnecter.
3. `0` : erreur réseau, nouvelles tentatives jusqu’au retour du réseau, puis reprise avec
   `Last-Event-ID`.
4. `2` : statut `404` et type `text/html`, abandon définitif.
5. `0` à chaque fois : le navigateur considère la fin de réponse comme une coupure et se
   reconnecte après `retry`. Le flux « marche », mais avec une reconnexion par annonce :
   c’est de l’interrogation longue déguisée. Il faut garder la réponse ouverte.

:::

### Exercice 2 — Afficher le nombre de connectés

Le serveur de l’exercice 2 de la leçon 2 envoie des événements
`event: presence` avec `data: {"count":3}`. Complète `app.js` pour afficher « 3 voisins
connectés » dans un élément `<p id="presence">`, et explique pourquoi `onmessage` ne suffit
pas.

:::solution

```js norun
const presence = document.querySelector('#presence');

source.addEventListener('presence', (event) => {
  const { count } = JSON.parse(event.data);
  presence.textContent = `${count} ${count > 1 ? 'voisins connectés' : 'voisin connecté'}`;
});
```

L’événement a un champ `event: presence` : son type est `presence`, pas `message`. Il n’est
donc livré qu’aux écouteurs enregistrés pour ce nom ; `onmessage` ne le verrait jamais.

:::

### Exercice 3 — Libérer la connexion d’un onglet caché

Pour économiser les connexions, la page doit fermer son flux quand l’onglet est caché, puis
le rouvrir quand il redevient visible, **sans perdre** les annonces publiées entre-temps.
Écris le client, puis la modification d’une ligne côté serveur. Indice : l’événement
`visibilitychange` du `document` et la propriété `document.visibilityState` (`'visible'` ou
`'hidden'`).

:::solution

```js norun
// visible.js — un flux seulement quand l’onglet est visible
const list = document.querySelector('#announcements');
let source = null;
let lastId = 0; // dernier identifiant reçu, conservé entre deux EventSource

function show(announcement, isAlert) {
  const item = document.createElement('li');
  item.textContent = announcement.text;
  if (isAlert) item.classList.add('alert');
  list.prepend(item);
}

function onAnnouncement(event) {
  lastId = Number(event.lastEventId);
  show(JSON.parse(event.data), event.type === 'alert');
}

function start() {
  // Un nouvel EventSource n’envoie pas Last-Event-ID : on passe l’id dans l’URL
  source = new EventSource(`/api/announcements/stream?since=${lastId}`);
  source.addEventListener('announcement', onAnnouncement);
  source.addEventListener('alert', onAnnouncement);
}

function stop() {
  source.close();
  source = null;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    stop();
  } else if (source === null) {
    start();
  }
});

start();
```

Côté serveur, on accepte l’identifiant de l’URL quand l’en-tête est absent :

```js norun
const lastEventId = Number(req.get('Last-Event-ID') ?? req.query.since);
```

Lors d’une reconnexion automatique, le navigateur réutilise l’URL d’origine mais envoie aussi
l’en-tête, qui a la priorité et qui est plus à jour. Essai avec Chromium : une annonce reçue,
flux fermé, deux annonces publiées, flux rouvert. Le serveur affiche
`Reprise après l’id 1 : 2 annonce(s) rejouée(s)` et la liste contient les trois annonces.

:::

## Récapitulatif

- `new EventSource(url)` ouvre un `GET` ; on ne peut ajouter ni en-tête ni corps, les cookies
  partent automatiquement en même origine.
- `onmessage` ne reçoit que les événements sans type ; les autres s’écoutent avec
  `addEventListener('nom', …)`. `event.data` est toujours une chaîne.
- `readyState` vaut `0` (connexion), `1` (ouvert) ou `2` (fermé). Dans l’écouteur `error`,
  c’est lui qui dit si le navigateur réessaie.
- Coupure réseau ou serveur arrêté : reconnexion automatique au rythme de `retry`, avec
  `Last-Event-ID`. Statut non `200` ou mauvais `Content-Type` : abandon définitif.
- `Last-Event-ID` n’est envoyé que par les reconnexions automatiques d’un même objet.
- Autre origine : `withCredentials: true` côté navigateur, `Access-Control-Allow-Origin`
  précis et `Access-Control-Allow-Credentials: true` côté serveur.
- Un seul flux par page, HTTP/2 en production, et éventuellement fermeture des onglets
  cachés, pour respecter la limite des six connexions.
- Affiche les données avec `textContent`, jamais `innerHTML`.
