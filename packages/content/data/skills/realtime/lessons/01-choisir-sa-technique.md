---
title: Interrogation, SSE ou WebSocket ?
summary: Comprendre pourquoi HTTP seul ne suffit pas pour le temps réel, et choisir entre interrogation périodique, Server-Sent Events et WebSocket.
durationMinutes: 50
sources:
  - title: MDN — Utiliser les évènements envoyés par le serveur
    url: https://developer.mozilla.org/fr/docs/Web/API/Server-sent_events
  - title: MDN — L’API WebSocket
    url: https://developer.mozilla.org/fr/docs/Web/API/WebSockets_API
  - title: WHATWG HTML — Server-sent events
    url: https://html.spec.whatwg.org/multipage/server-sent-events.html
  - title: IETF — RFC 6455, The WebSocket Protocol
    url: https://www.rfc-editor.org/rfc/rfc6455.html
---

## Le problème : le serveur ne parle jamais en premier

Tout au long de cette compétence, tu construis **« Le fil du quartier »**, un petit site pour
les habitants d’un quartier. Il a deux parties :

- un **fil d’annonces** publié par la mairie de quartier : « Coupure d’eau rue des Lilas de
  9 h à 12 h », « Marché de Noël samedi » ;
- une **discussion** où les voisins s’écrivent : « Qui a perdu un chat roux ? ».

Dans les deux cas, une nouveauté doit apparaître chez tout le monde **sans recharger la
page**. Or HTTP, tel que tu le pratiques depuis le début, fonctionne toujours dans le même
sens : le **client** envoie une requête, le **serveur** répond, et l’échange est terminé. Le
serveur ne peut pas décider tout seul d’écrire au navigateur quand une annonce arrive : il
n’a aucune requête à laquelle répondre.

Il existe trois grandes familles de solutions :

1. **l’interrogation** (*polling*) : le navigateur redemande régulièrement « quoi de neuf ? » ;
2. les **Server-Sent Events** (SSE) : le navigateur ouvre une requête HTTP dont la réponse ne
   se termine jamais, et le serveur y écrit un événement à chaque nouveauté ;
3. **WebSocket** : après une poignée de main HTTP, la connexion devient un canal où chacun
   peut envoyer des messages quand il veut, dans les deux sens.

Cette leçon te les montre en fonctionnement et te donne les critères pour choisir. Les
leçons suivantes approfondissent SSE (leçons 2 et 3), puis WebSocket (leçons 4 à 6).

## L’interrogation périodique (*polling*)

### Le principe

C’est la solution la plus simple : le navigateur appelle une route ordinaire toutes les
quelques secondes. Pour ne pas tout retélécharger, il indique le dernier identifiant reçu
avec un paramètre `since`, et le serveur ne renvoie que les annonces plus récentes.

Côté navigateur, une fois la page chargée :

```js norun
// Interrogation simple : une requête toutes les 5 secondes
let lastId = 0;

async function poll() {
  try {
    const response = await fetch(`/api/announcements?since=${lastId}`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    for (const announcement of await response.json()) {
      show(announcement); // ajoute un <li> avec textContent
      lastId = announcement.id;
    }
  } catch (error) {
    console.warn('Interrogation échouée :', error.message);
  }
}

setInterval(poll, 5000);
```

Tout ce que tu sais déjà fonctionne : `fetch`, les codes de statut, le cache HTTP, les
middlewares Express, les outils réseau du navigateur. C’est un vrai avantage.

### Ce que ça coûte

Le défaut se voit en calculant. Imagine 500 habitants qui gardent la page ouverte, une
interrogation toutes les 5 secondes, et quatre annonces par heure :

```js
// Combien de requêtes l’interrogation périodique coûte-t-elle ?
const users = 500; // personnes qui gardent la page ouverte
const intervalSeconds = 5; // une requête toutes les 5 secondes
const announcementsPerHour = 4; // nouveautés réelles

const requestsPerHour = users * (3600 / intervalSeconds);
const usefulRequests = users * announcementsPerHour; // au mieux, une requête utile par nouveauté
console.log(`Requêtes par heure : ${requestsPerHour}`);
console.log(`Requêtes par seconde en moyenne : ${requestsPerHour / 3600}`);
console.log(`Part des réponses utiles : ${((usefulRequests / requestsPerHour) * 100).toFixed(2)} %`);
console.log(`Retard moyen d’une annonce : ${intervalSeconds / 2} s`);
```

```text
Requêtes par heure : 360000
Requêtes par seconde en moyenne : 100
Part des réponses utiles : 0.56 %
Retard moyen d’une annonce : 2.5 s
```

Plus de 99 % des réponses sont des tableaux vides `[]`. Et chacune transporte ses en-têtes :
une réponse vide de l’exemple ci-dessous pèse 233 octets d’en-têtes pour 2 octets de corps.
Tu fais face à un compromis sans issue : interroger plus souvent réduit le retard mais
multiplie les requêtes ; interroger moins souvent soulage le serveur mais retarde les
annonces.

L’interrogation périodique reste un bon choix quand les nouveautés sont **rares** et qu’un
retard de quelques dizaines de secondes est **acceptable** : l’état d’une commande, la
météo, le nombre de places restantes d’un atelier.

## L’interrogation longue (*long polling*)

### Le principe

Variante astucieuse : le serveur **ne répond pas tout de suite** quand il n’a rien de neuf.
Il garde la requête ouverte jusqu’à ce qu’une annonce arrive, ou jusqu’à un délai maximal.
Le navigateur relance une requête dès qu’il a reçu la réponse. Résultat : presque pas de
réponses vides, et une annonce arrive dès qu’elle est publiée.

### Le serveur

Crée un dossier `long-polling`, puis :

```bash
npm init -y
npm pkg set type=module
npm install express@5
```

```js
// server.js — annonces du quartier : interrogation simple et longue
import path from 'node:path';
import express from 'express';

const app = express();
app.use(express.json());
app.use(express.static(path.join(import.meta.dirname, 'public')));

const announcements = [];
const waiting = new Set(); // requêtes de long polling en attente

app.get('/api/announcements', (req, res) => {
  const since = Number(req.query.since ?? 0);
  const fresh = announcements.filter((item) => item.id > since);
  if (fresh.length > 0 || req.query.wait !== '1') {
    res.json(fresh); // interrogation simple : réponse immédiate, même vide
    return;
  }
  // Long polling : on garde la requête ouverte jusqu’à une nouveauté, 25 s au plus
  const entry = { res };
  entry.timer = setTimeout(() => {
    waiting.delete(entry);
    res.json([]);
  }, 25_000);
  waiting.add(entry);
  req.on('close', () => {
    clearTimeout(entry.timer);
    waiting.delete(entry);
  });
});

app.post('/api/announcements', (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (text === '') {
    res.status(400).json({ error: 'Le texte est obligatoire' });
    return;
  }
  const announcement = { id: announcements.length + 1, text };
  announcements.push(announcement);
  for (const entry of waiting) {
    clearTimeout(entry.timer);
    entry.res.json([announcement]); // réveille chaque client en attente
  }
  waiting.clear();
  res.status(201).json(announcement);
});

app.listen(3000, () => console.log('Annonces sur http://localhost:3000'));
```

Points à remarquer :

- la même route sert les deux modes : sans `wait=1`, elle répond immédiatement ;
- une requête en attente est rangée dans l’ensemble `waiting` avec sa réponse `res` : la
  route `POST` s’en sert pour répondre **plus tard** à des requêtes arrivées avant elle ;
- `req.on('close')` est émis quand l’échange se termine : soit la réponse a été envoyée,
  soit le client est parti avant (onglet fermé, réseau coupé). Dans les deux cas, on annule
  le minuteur et on retire l’entrée ; sans ce nettoyage, un client parti resterait en
  mémoire ;
- le délai maximal de 25 secondes évite qu’un intermédiaire (proxy, répartiteur de charge)
  ne coupe une requête jugée trop longue : beaucoup ferment une connexion restée muette
  trop longtemps.

### L’essai avec curl

Lance `node server.js`, puis dans un second terminal :

```bash
curl -s -w '\n' 'http://localhost:3000/api/announcements?since=0'
(sleep 3; curl -s --json '{"text":"Vide-grenier dimanche"}' http://localhost:3000/api/announcements > /dev/null) &
curl -s -w '\ndurée : %{time_total} s\n' 'http://localhost:3000/api/announcements?since=0&wait=1'
curl -s -w '\ndurée : %{time_total} s\n' 'http://localhost:3000/api/announcements?since=1&wait=1'
```

La deuxième ligne publie une annonce trois secondes plus tard, en arrière-plan. L’option
`-w` ajoute un saut de ligne (et la durée) après chaque réponse. Sortie obtenue (les durées
varient légèrement) :

```text
[]
[{"id":1,"text":"Vide-grenier dimanche"}]
durée : 3.013407 s
[]
durée : 25.007691 s
```

La requête en attente a été réveillée **dès** la publication, au bout de trois secondes.
La dernière, qui n’avait rien à attendre, a reçu `[]` après le délai maximal de 25 secondes.

### Le client

```js norun
// polling.js — interrogation longue : une requête en attente à la fois
const list = document.querySelector('#announcements');
let lastId = 0;

function show(announcement) {
  const item = document.createElement('li');
  item.textContent = announcement.text;
  list.append(item);
  lastId = announcement.id;
}

async function longPoll() {
  while (true) {
    try {
      const response = await fetch(`/api/announcements?since=${lastId}&wait=1`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      for (const announcement of await response.json()) {
        show(announcement);
      }
    } catch (error) {
      console.warn('Échec, nouvel essai dans 5 s :', error.message);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

longPoll();
```

Cette boucle `while (true)` ne bloque pas la page : chaque `await` rend la main à la boucle
d’événements. Dans l’onglet Réseau, après deux publications, on voit les requêtes se
succéder, chacune avec le dernier identifiant reçu :

```text
/api/announcements?since=0&wait=1
/api/announcements?since=1&wait=1
/api/announcements?since=2&wait=1
```

Le paramètre `since` est essentiel : si deux annonces arrivent pendant que le navigateur
relance sa requête, la suivante les renvoie toutes les deux. Rien n’est perdu.

### Ses limites

L’interrogation longue fonctionne partout où HTTP fonctionne, et c’est pour cela qu’elle a
longtemps servi de solution de repli. Mais chaque message coûte encore une requête complète
avec ses en-têtes, le serveur doit gérer les requêtes en attente à la main, et le navigateur
ne peut toujours pas **envoyer** quoi que ce soit par ce canal. Les deux techniques suivantes
sont conçues pour ce problème.

## Server-Sent Events : une réponse qui ne se termine pas

Avec les **Server-Sent Events** (SSE, « événements envoyés par le serveur »), le navigateur
fait **une seule** requête `GET`. Le serveur répond avec le type `text/event-stream` et ne
termine jamais sa réponse : il y écrit un bloc de texte à chaque nouveauté. Voici ce qui
circule réellement dans cette réponse (tu l’obtiendras toi-même à la leçon suivante) :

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

Côté navigateur, l’objet `EventSource` lit ce flux et déclenche un événement JavaScript par
bloc. Ce qu’il faut retenir dès maintenant :

- **un seul sens** : du serveur vers le navigateur. Pour envoyer quelque chose, le
  navigateur utilise un `fetch` ordinaire ;
- **du texte** en UTF-8 uniquement (on y met souvent du JSON) ;
- **reconnexion automatique** : si la connexion tombe, le navigateur se reconnecte seul et
  envoie l’en-tête `Last-Event-ID` avec le dernier identifiant reçu, ce qui permet au
  serveur de renvoyer ce qui a été manqué ;
- c’est du **HTTP ordinaire** : cookies, middlewares Express, proxys et outils réseau
  fonctionnent comme d’habitude. Seule précaution : un intermédiaire qui met les réponses en
  tampon (*buffer*) retarde les événements, on le verra.

### La limite des six connexions en HTTP/1.1

Les navigateurs limitent le nombre de connexions HTTP/1.1 simultanées vers un même domaine.
MDN signale que pour SSE cette limite est très basse, **six** connexions par navigateur et
par domaine, tous onglets confondus. Une connexion SSE reste ouverte en permanence : elle
occupe donc l’une de ces places tant que la page est ouverte.

L’essai a été fait avec Chromium sur le serveur de la leçon 2, en HTTP/1.1 sur `localhost` :
six onglets ouvrent chacun un `EventSource`. Résultat :

```text
onglets 1 à 6 : flux SSE ouvert
onglet 1 : un fetch vers le même serveur reste bloqué (abandonné au bout de 3 s)
onglet 7 : la page ne se charge pas ; elle s’affiche dès qu’on ferme l’onglet 2 (ici, au bout de 4 s)
```

Le septième onglet ne peut même pas télécharger la page HTML : toutes les places sont
prises. Avec **HTTP/2**, ce problème disparaît : toutes les requêtes vers un serveur
partagent une seule connexion, sur laquelle le serveur annonce combien de flux simultanés il
accepte (la RFC 9113, qui définit HTTP/2, recommande d’en autoriser au moins 100). Les
navigateurs n’utilisent HTTP/2 qu’en HTTPS ; en production, c’est en général le proxy
inverse placé devant Node.js (Caddy, Nginx…) qui parle HTTP/2 au navigateur.

## WebSocket : un canal dans les deux sens

**WebSocket** (RFC 6455) commence aussi par une requête HTTP, mais une requête spéciale qui
demande à **changer de protocole** :

```http
GET /ws/chat HTTP/1.1
Host: localhost:3000
Connection: Upgrade
Upgrade: websocket
Sec-WebSocket-Version: 13
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
```

Si le serveur accepte, il répond `101 Switching Protocols`. À partir de là, la connexion TCP
ne transporte plus du HTTP mais des **trames** WebSocket : chaque côté peut envoyer un
message à tout moment, sans requête préalable.

- **deux sens**, sur une seule connexion : idéal pour une discussion, un jeu, un éditeur
  partagé ;
- **texte ou binaire** ;
- **pas de reconnexion automatique** : c’est à ton code de la gérer (leçon 5) ;
- **hors de HTTP après la poignée de main** : les middlewares Express, le cache, les codes
  de statut ne s’appliquent plus aux messages. L’authentification et les contrôles se font au
  moment de la poignée de main (leçon 6) ;
- les **proxys** doivent savoir relayer la demande de changement de protocole. Un proxy
  inverse mal configuré, ou certains proxys d’entreprise, bloquent ou coupent WebSocket ;
- une connexion WebSocket classique occupe sa **propre connexion TCP**. La RFC 8441 définit
  un moyen d’ouvrir WebSocket sur HTTP/2, mais il faut que le navigateur, les proxys et le
  serveur le prennent en charge ; ce n’est pas le cas du paquet `ws` utilisé dans ce cours,
  qui fonctionne avec la poignée de main HTTP/1.1.

:::note[Et Socket.IO ?]
Tu croiseras souvent **Socket.IO**, une bibliothèque populaire. Elle définit son propre
protocole au-dessus de WebSocket, avec des fonctions toutes prêtes (salons, accusés de
réception, repli sur l’interrogation longue). Mais un client WebSocket standard ne peut pas
dialoguer avec un serveur Socket.IO : il faut la bibliothèque des deux côtés. Ce cours
utilise l’API WebSocket standard et le paquet `ws`, pour que tu comprennes ce que ces
bibliothèques font à ta place.
:::

## Comparer et choisir

| Critère | Interrogation (simple ou longue) | Server-Sent Events | WebSocket |
| --- | --- | --- | --- |
| Sens des messages | Client → serveur, réponse à chaque fois | Serveur → client | Les deux, à tout moment |
| Format | Tout ce que HTTP transporte | Texte UTF-8 | Texte ou binaire |
| Reconnexion | Chaque requête est indépendante | Automatique, avec `Last-Event-ID` | À programmer soi-même |
| Proxys | Aucun souci | Bien, sauf mise en tampon | Doivent accepter le changement de protocole |
| HTTP/2 | Oui | Oui, et la limite des six connexions disparaît | Seulement avec la RFC 8441, si navigateur, proxys et serveur la prennent en charge |
| Outils HTTP (cookies, middlewares, curl) | Tous | Tous | À la poignée de main seulement |
| Coût côté serveur | Beaucoup de requêtes, souvent inutiles | Une connexion ouverte par client | Une connexion ouverte par client |

Une démarche simple :

1. **Les nouveautés sont rares et le retard acceptable** ? Interrogation périodique. Rien à
   ajouter à ton serveur.
2. **Le serveur pousse, le client écoute** (notifications, fil d’actualité, progression d’une
   tâche, tableau de bord) ? **SSE**. Le client peut toujours envoyer ses actions par `fetch`.
3. **Les deux côtés parlent souvent et vite** (discussion animée, jeu, édition collaborative,
   curseurs partagés) ou il faut du binaire ? **WebSocket**.

Pour notre fil rouge : le **fil d’annonces** sera en SSE (la mairie publie, les habitants
lisent), la **discussion** en WebSocket. Une discussion en SSE pour la réception plus
`fetch` en `POST` pour l’envoi serait aussi une solution défendable, surtout si les messages
sont peu nombreux : ce qui compte, c’est de savoir justifier ton choix.

### Le coût des connexions ouvertes

Avec SSE et WebSocket, chaque client garde une connexion ouverte. Pour Node.js, une
connexion qui attend sans rien faire coûte peu : la boucle d’événements ne s’en occupe que
lorsqu’il se passe quelque chose. Mais chaque connexion occupe tout de même de la mémoire et
un descripteur de fichier du système, et chaque serveur ne connaît **que ses propres**
clients. Si tu lances plusieurs instances de ton serveur, une annonce publiée sur l’une doit
être transmise aux autres (par exemple avec `LISTEN`/`NOTIFY` de PostgreSQL) : c’est un sujet
d’architecture qui dépasse ce cours, mais garde-le en tête avant de multiplier les instances.

## Pièges et idées reçues

- **« WebSocket est toujours plus moderne, donc meilleur. »** Non : pour un flux à sens
  unique, SSE est plus simple, passe mieux les proxys et se reconnecte tout seul.
- **« SSE ne permet pas au client d’envoyer des données. »** Pas par le flux, mais rien
  n’empêche d’utiliser `fetch` à côté. C’est même la manière normale de faire.
- **Interroger toutes les secondes « pour être réactif »** : le coût est multiplié par cinq
  par rapport à 5 secondes, pour un gain que l’utilisateur ne voit souvent pas.
- **Oublier `since`** dans une interrogation : les annonces publiées pendant qu’une requête
  est en route sont perdues, ou affichées deux fois.
- **Ouvrir un flux SSE par composant de la page** : en HTTP/1.1, quelques onglets suffisent
  à épuiser les six connexions. Regroupe les types d’événements dans un seul flux.
- **Croire que Socket.IO est « du WebSocket »** : c’est un protocole différent, avec son
  propre client.

## Exercices

### Exercice 1 — Choisir pour chaque besoin

Pour chaque fonctionnalité, choisis interrogation périodique, SSE ou WebSocket, et justifie en
une phrase :

1. la barre de progression d’un import de fichier qui dure deux minutes ;
2. un tableau blanc partagé où plusieurs personnes dessinent en même temps ;
3. le nombre de places restantes d’un atelier, affiché sur sa fiche ;
4. une cloche de notifications (« Bob a répondu à ton annonce ») ;
5. un jeu de morpion à deux joueurs.

:::solution

1. **SSE** : le serveur pousse la progression, le client écoute. Une interrogation toutes
   les 2 secondes serait aussi acceptable pour une tâche ponctuelle.
2. **WebSocket** : beaucoup de petits messages dans les deux sens, avec une latence faible.
3. **Interrogation périodique** (par exemple toutes les 30 secondes), voire un simple
   rechargement : la valeur change rarement et un léger retard n’a pas de conséquence.
4. **SSE** : un flux descendant ; marquer une notification comme lue se fait avec un
   `fetch` ordinaire.
5. **WebSocket** est le choix naturel (coups dans les deux sens). SSE plus `fetch` en `POST`
   fonctionnerait aussi, car les coups sont peu fréquents : l’essentiel est la justification.

:::

### Exercice 2 — Le coût d’une interrogation

Reprends le calcul de la leçon pour 2 000 habitants qui interrogent toutes les 10 secondes.
Combien de requêtes par seconde le serveur reçoit-il ? Quel est le retard moyen d’une
annonce ? Combien de requêtes par seconde recevrait-il avec SSE une fois les connexions
établies, s’il n’y a aucune annonce ?

:::solution

```js
const users = 2000;
const intervalSeconds = 10;
console.log(users / intervalSeconds); // requêtes par seconde
console.log(intervalSeconds / 2); // retard moyen en secondes
```

```text
200
5
```

- 2 000 × 3 600 / 10 = 720 000 requêtes par heure, soit **200 requêtes par seconde**.
- Une annonce arrive à un moment quelconque entre deux interrogations : en moyenne, elle
  attend la moitié de l’intervalle, **5 secondes**.
- Avec SSE, une fois les 2 000 connexions ouvertes, le serveur ne reçoit **aucune** requête
  tant qu’il n’y a rien à dire (à part les reconnexions occasionnelles). En contrepartie, il
  garde 2 000 connexions ouvertes.

:::

### Exercice 3 — Lire le serveur d’interrogation longue

Dans le serveur de la leçon :

1. Un habitant vient de recevoir l’annonce 1. Pendant que son navigateur relance sa
   requête, les annonces 2 et 3 sont publiées. Les reçoit-il ? Par quel chemin du code ?
2. Pourquoi le serveur répond-il `[]` au bout de 25 secondes au lieu d’attendre
   indéfiniment ?
3. Un habitant ferme son onglet pendant une attente. Quelles lignes évitent une fuite de
   mémoire ?

:::solution

1. Oui. Sa nouvelle requête porte `since=1`. Quand elle arrive, `fresh` contient déjà les
   annonces 2 et 3 : la condition `fresh.length > 0` est vraie et le serveur répond
   **immédiatement** avec les deux, sans mettre la requête en attente. C’est tout l’intérêt
   de `since` : le serveur répond en fonction de ce que le client a déjà vu, pas de ce qui
   arrive pendant qu’il attend.
2. Une requête sans réponse pendant longtemps risque d’être coupée par un intermédiaire
   (proxy, répartiteur de charge) ou par le client lui-même. Répondre `[]` régulièrement
   garde la situation sous contrôle : le client relance simplement une nouvelle attente.
3. Le gestionnaire `req.on('close', …)` : il annule le minuteur (`clearTimeout`) et retire
   l’entrée de `waiting`. Sans lui, la réponse d’un client parti resterait dans l’ensemble
   jusqu’à la prochaine annonce, et le minuteur jusqu’à son expiration.

:::

## Récapitulatif

- HTTP est à l’initiative du client : pour « pousser » une nouveauté, il faut une technique
  dédiée.
- L’**interrogation périodique** est simple mais coûteuse et retardée ; elle convient aux
  données qui changent rarement.
- L’**interrogation longue** garde la requête ouverte jusqu’à une nouveauté ; elle fonctionne
  partout mais coûte une requête par message et reste à sens unique.
- **SSE** : une réponse HTTP sans fin, du serveur vers le client, en texte, avec reconnexion
  automatique et `Last-Event-ID`. En HTTP/1.1, attention à la limite de six connexions par
  domaine ; HTTP/2 la supprime.
- **WebSocket** : une poignée de main HTTP (`101 Switching Protocols`), puis un canal
  bidirectionnel texte ou binaire. Pas de reconnexion automatique, et les proxys doivent
  accepter le changement de protocole.
- Choisis d’après le **sens des échanges**, la **fréquence**, l’infrastructure (proxys,
  HTTP/2) et ce que tu sais maintenir. Socket.IO est une alternative, avec son propre
  protocole.
