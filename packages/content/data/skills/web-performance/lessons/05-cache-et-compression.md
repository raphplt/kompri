---
title: Cache HTTP et compression des fichiers statiques
summary: Donner à chaque ressource la bonne politique de cache grâce aux noms versionnés, et compresser les réponses avec Express 5.
durationMinutes: 65
sources:
  - title: MDN — Mise en cache HTTP
    url: https://developer.mozilla.org/fr/docs/Web/HTTP/Guides/Caching
  - title: MDN — Cache-Control
    url: https://developer.mozilla.org/fr/docs/Web/HTTP/Reference/Headers/Cache-Control
  - title: MDN — Compression HTTP
    url: https://developer.mozilla.org/fr/docs/Web/HTTP/Guides/Compression
  - title: Express — Middleware compression
    url: https://expressjs.com/en/resources/middleware/compression.html
---

La requête la plus rapide est celle qu’on n’envoie pas. La deuxième plus rapide transporte
le moins d’octets possible. Cette leçon s’occupe de ces deux leviers pour les fichiers
**statiques** (CSS, JavaScript, images, polices) : le **cache HTTP**, pour que le visiteur
qui revient ne retélécharge rien d’inutile, et la **compression**, pour que le premier
téléchargement soit plus léger.

Tu connais déjà les bases, vues dans la compétence HTTP : `Cache-Control` avec `max-age`,
`no-cache`, `no-store`, `private` et `public`, la revalidation avec `ETag` et
`If-None-Match` qui renvoie `304 Not Modified`, et l’idée qu’un fichier dont le nom change
à chaque version peut être gardé très longtemps. Ajoutons un fait propre à Express :
`express.static` envoie par défaut `Cache-Control: public, max-age=0`, avec un `ETag` et
un `Last-Modified`. Nous allons construire une vraie stratégie à partir de ces briques.

## Le problème : fraîcheur ou mise à jour, il faut choisir… ou pas

Deux réglages naïfs, deux échecs :

- **`max-age=0` partout** (le défaut d’`express.static`) : chaque fichier est revalidé à
  chaque visite. Le `304` est léger, mais c’est **un aller-retour par fichier**. Sur un
  réseau mobile à 150 ms d’aller-retour, vingt fichiers revalidés coûtent cher, même sans
  télécharger un octet de contenu.
- **`max-age` long partout** : la page est instantanée… jusqu’à ta prochaine mise en
  ligne. Les visiteurs gardent l’ancien CSS et l’ancien JavaScript, parfois avec le
  nouveau HTML : page cassée, bug « corrigé » qui persiste chez eux, et aucun moyen de
  forcer leur navigateur à oublier.

Et ne rien envoyer du tout n’est pas une solution : sans `Cache-Control` ni `Expires`, la
norme HTTP (RFC 9111) autorise les caches à calculer eux-mêmes une durée de fraîcheur
**heuristique** à partir de `Last-Modified` (elle cite 10 % de l’âge du fichier comme valeur
typique). Une page modifiée il y a 30 jours peut alors être réutilisée pendant trois jours
sans demander. Sois toujours explicite.

## La solution : des noms versionnés

L’idée : **le nom du fichier change quand son contenu change**. On ajoute au nom une
**empreinte** (*hash*) calculée à partir du contenu : `style.css` devient
`style.823768994f.css`. Conséquences :

- le contenu à une URL donnée ne change **jamais** : on peut le garder un an sans risque ;
- une nouvelle version a une nouvelle URL : le navigateur la télécharge forcément ;
- seul le HTML, qui contient les liens vers ces fichiers, doit rester frais. Son nom à lui
  ne change pas (`/`, `/index.html`), il est donc revalidé à chaque visite.

Vite fait cela automatiquement au `build` (fichiers `assets/index-<empreinte>.js`).
Pour comprendre le mécanisme, écrivons-le nous-mêmes.

### Un script de construction minimal

```text
cache-demo/
  package.json        "type": "module", dépendances express et compression
  build.js
  server.js
  src/
    index.html
    style.css         ta feuille de style (dans l’exemple, environ 32 Kio)
    app.js
```

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Jardin partagé</title>
  <link rel="stylesheet" href="/style.css">
  <script type="module" src="/app.js"></script>
</head>
<body>
  <h1>Jardin partagé</h1>
  <p id="status">Chargement…</p>
</body>
</html>
```

```js
const status = document.querySelector('#status');
status.textContent = 'Prêt.';
```

```js
// build.js — copie src/ vers public/ en ajoutant une empreinte aux noms des ressources
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const srcDir = path.join(import.meta.dirname, 'src');
const publicDir = path.join(import.meta.dirname, 'public');
const assetsDir = path.join(publicDir, 'assets');

await rm(publicDir, { recursive: true, force: true });
await mkdir(assetsDir, { recursive: true });

let html = await readFile(path.join(srcDir, 'index.html'), 'utf8');

for (const file of ['style.css', 'app.js']) {
  const content = await readFile(path.join(srcDir, file));
  // Empreinte : 10 premiers caractères du SHA-256 du contenu
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 10);
  const { name, ext } = path.parse(file);
  const hashedName = `${name}.${hash}${ext}`;
  await writeFile(path.join(assetsDir, hashedName), content);
  // Le HTML pointe désormais vers le fichier versionné
  html = html.replace(`/${file}`, `/assets/${hashedName}`);
  console.log(`${file} -> assets/${hashedName}`);
}

await writeFile(path.join(publicDir, 'index.html'), html);
console.log('index.html réécrit');
```

```bash
node build.js
```

Sortie obtenue (l’empreinte de `style.css` dépend de **ton** contenu) :

```text
style.css -> assets/style.823768994f.css
app.js -> assets/app.947302a370.js
index.html réécrit
```

`public/index.html` contient maintenant
`<link rel="stylesheet" href="/assets/style.823768994f.css">` et
`<script type="module" src="/assets/app.947302a370.js">`. Modifie une seule lettre de
`app.js` et relance : son empreinte change, celle de `style.css` non. Seul le fichier
modifié sera retéléchargé par les visiteurs.

Ce script est volontairement simple : il ne gère que deux fichiers et un remplacement de
texte. Un vrai outil gère aussi les images et polices référencées dans le CSS, les imports
entre modules, et supprime les anciennes versions plus tard (pas tout de suite : un visiteur
qui a encore l’ancien HTML ouvert doit pouvoir charger l’ancien JavaScript).

## Le serveur : une politique par type de ressource

```js
// server.js — fichiers statiques avec cache et compression
import path from 'node:path';
import compression from 'compression';
import express from 'express';

const app = express();
const publicDir = path.join(import.meta.dirname, 'public');

// 1. Compression des réponses textuelles (br ou gzip selon Accept-Encoding)
app.use(compression());

// 2. Ressources versionnées : leur contenu ne change jamais à cette URL
app.use(
  '/assets',
  express.static(path.join(publicDir, 'assets'), {
    maxAge: '1y',
    immutable: true,
  }),
);

// 3. Tout le reste (index.html…) : à revalider à chaque utilisation
app.use(
  express.static(publicDir, {
    setHeaders(res) {
      res.setHeader('Cache-Control', 'no-cache');
    },
  }),
);

app.listen(3000, () => console.log('http://localhost:3000'));
```

```bash
npm install express compression
node server.js
```

- `maxAge: '1y'` produit `max-age=31536000` (365 jours en secondes) ; `immutable: true`
  ajoute la directive `immutable`.
- `setHeaders` est appelé pour chaque fichier servi, **avant** qu’`express.static` pose son
  propre `Cache-Control` ; comme l’en-tête existe déjà, il n’est pas remplacé.
- `ETag` et `Last-Modified` restent envoyés par `express.static` : ils servent à la
  revalidation du HTML.

### Vérifier avec curl

```bash
curl -s -D - -o /dev/null http://localhost:3000/
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Cache-Control: no-cache
Accept-Ranges: bytes
Last-Modified: Sun, 06 Dec 2026 10:32:51 GMT
ETag: W/"186-1a24ae9e1a9"
Content-Type: text/html; charset=utf-8
Content-Length: 390
Vary: Accept-Encoding
Date: Sun, 06 Dec 2026 10:58:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

`-D -` affiche les en-têtes, `-o /dev/null` jette le corps. L’`ETag` d’`express.static` est
**faible** (préfixe `W/`) : il est calculé à partir de la taille et de la date de
modification du fichier. Revalidation :

```bash
curl -s -D - -o /dev/null -H 'If-None-Match: W/"186-1a24ae9e1a9"' http://localhost:3000/
```

```http
HTTP/1.1 304 Not Modified
X-Powered-By: Express
Cache-Control: no-cache
Accept-Ranges: bytes
Last-Modified: Sun, 06 Dec 2026 10:32:51 GMT
ETag: W/"186-1a24ae9e1a9"
Date: Sun, 06 Dec 2026 10:58:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

Et une ressource versionnée :

```bash
curl -s -D - -o /dev/null http://localhost:3000/assets/style.823768994f.css
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Accept-Ranges: bytes
Cache-Control: public, max-age=31536000, immutable
Last-Modified: Sun, 06 Dec 2026 10:32:51 GMT
ETag: W/"7e77-1a24ae9e1a5"
Content-Type: text/css; charset=utf-8
Content-Length: 32375
Vary: Accept-Encoding
Date: Sun, 06 Dec 2026 10:58:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

### Ce que fait le navigateur

Requêtes reçues par le serveur (journal ajouté pour l’occasion) quand Chromium charge la
page, la quitte, puis y revient par une nouvelle navigation :

```text
1re visite : GET / 200, GET /assets/app.947302a370.js 200, GET /assets/style.823768994f.css 200
2e visite  : GET / 304
```

À la deuxième visite, le CSS et le JavaScript ne sont **même pas demandés** : ils sont
frais pour un an. Seul le HTML est revalidé, et il n’a pas changé : `304`. Dans le panneau
Réseau (cache activé), ces fichiers apparaissent avec la mention *(memory cache)* ou
*(disk cache)* dans la colonne Size. Après une mise en ligne, le HTML revalidé renvoie un
`200` avec les **nouveaux** noms de fichiers, et seuls ceux-là sont téléchargés.

:::note[À propos d’`immutable`]
`immutable` dit : « ce contenu ne changera jamais, inutile de le revalider, même quand
l’utilisateur recharge la page ». D’après les tables de compatibilité de MDN, Firefox et
Safari en tiennent compte, Chrome non ; mais Chrome ne revalide déjà pas les ressources
encore fraîches lors d’un rechargement normal. Dans tous les cas, c’est `max-age` qui fait
l’essentiel du travail.

:::

### Les autres réponses

| Réponse                                          | `Cache-Control` conseillé                    |
| ------------------------------------------------ | -------------------------------------------- |
| Fichier versionné (CSS, JS, police, image)       | `public, max-age=31536000, immutable`        |
| HTML, fichier au nom fixe (`/favicon.ico`)       | `no-cache` (avec `ETag`) ou un `max-age` court |
| Réponse d’API personnelle (`/api/me`, panier)    | `no-store`                                   |
| Réponse d’API publique qui change souvent        | `no-cache`, ou `max-age` court               |

```js
// Quelle politique de cache pour quelle URL ?
const versioned = /^\/assets\/[\w-]+\.[0-9a-f]{10}\.(css|js|woff2|avif|webp|jpg|png|svg)$/;

function cacheControlFor(path) {
  if (path.startsWith('/api/')) return 'no-store'; // données dynamiques, souvent personnelles
  if (versioned.test(path)) return 'public, max-age=31536000, immutable'; // un an
  return 'no-cache'; // HTML et fichiers au nom fixe : revalidés à chaque fois
}

const paths = [
  '/',
  '/assets/app.947302a370.js',
  '/assets/style.css',
  '/favicon.ico',
  '/api/me',
];

for (const path of paths) {
  console.log(`${path.padEnd(28)} ${cacheControlFor(path)}`);
}
```

Sortie :

```text
/                            no-cache
/assets/app.947302a370.js    public, max-age=31536000, immutable
/assets/style.css            no-cache
/favicon.ico                 no-cache
/api/me                      no-store
```

Note `/assets/style.css` : un fichier sans empreinte dans `/assets` ne doit **pas** recevoir
le cache long. C’est exactement le genre d’erreur qui fait qu’un CSS corrigé n’arrive
jamais chez les visiteurs.

Une directive de plus à connaître : `stale-while-revalidate=<secondes>`
(`Cache-Control: max-age=60, stale-while-revalidate=300`). Après la fin de la fraîcheur, le
cache peut encore servir la copie périmée pendant 300 secondes **tout en** la revalidant en
arrière-plan : le visiteur n’attend pas. Utile pour une ressource qui peut avoir quelques
minutes de retard, jamais pour des données personnelles.

## La compression

### Le principe

Les fichiers texte (HTML, CSS, JavaScript, JSON, SVG) sont très **redondants** : mêmes mots
clés, mêmes noms de propriétés, mêmes balises. Un algorithme de compression les réduit
fortement. La négociation se fait par en-têtes :

1. Le navigateur annonce ce qu’il sait décompresser :
   `Accept-Encoding: gzip, deflate, br, zstd`.
2. Le serveur choisit, compresse, et l’indique : `Content-Encoding: br`.
3. Il ajoute `Vary: Accept-Encoding` : un cache intermédiaire doit garder une version par
   valeur d’`Accept-Encoding`, sinon il pourrait servir du Brotli à un client qui ne le lit
   pas.

| Encodage | Nom complet                  | Remarques                                                        |
| -------- | ---------------------------- | ---------------------------------------------------------------- |
| `gzip`   | gzip (DEFLATE)               | Universel, rapide                                                |
| `br`     | Brotli                       | Lu par tous les navigateurs actuels, annoncé sur les connexions sécurisées (HTTPS, localhost) ; meilleur taux aux réglages élevés |
| `zstd`   | Zstandard                    | Récent : Chrome 123+, Firefox 126+, Safari 26.3+ selon MDN       |

### Avec Express 5 : le middleware `compression`

Le serveur ci-dessus utilise déjà `app.use(compression())`, placé **avant** les middlewares
qui envoient les réponses. Avec curl, qui ne demande pas de compression par défaut, la
réponse est envoyée telle quelle (`Content-Length: 32375`). En annonçant les encodages d’un
navigateur :

```bash
curl -s -D - -o /dev/null -H 'Accept-Encoding: gzip, deflate, br, zstd' http://localhost:3000/assets/style.823768994f.css
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Accept-Ranges: bytes
Cache-Control: public, max-age=31536000, immutable
Last-Modified: Sun, 06 Dec 2026 10:32:51 GMT
ETag: W/"7e77-1a24ae9e1a5"
Content-Type: text/css; charset=utf-8
Vary: Accept-Encoding
Content-Encoding: br
Date: Sun, 06 Dec 2026 10:58:53 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked
```

- Brotli est choisi, bien que `zstd` soit annoncé : la version 1.8.2 de `compression`,
  utilisée ici, ne propose que `br`, `gzip` et `deflate`, avec une préférence pour `br`.
- `Content-Length` disparaît : la taille compressée n’est pas connue d’avance, la réponse
  est envoyée par morceaux (`Transfer-Encoding: chunked`).
- La feuille d’exemple, très répétitive, passe de 32 375 à 551 octets. Sur du code réel,
  attends plutôt une division par trois à cinq (voir plus bas).

Ce que le middleware ne compresse **pas**, et c’est voulu :

- les réponses de moins de **1 Kio** (option `threshold`) : le gain serait négligeable.
  `app.947302a370.js` (81 octets) part sans compression ;
- les types **non compressibles**, d’après leur `Content-Type` : JPEG, PNG, WebP, AVIF,
  WOFF2, vidéos sont déjà compressés ;
- les réponses qui portent `Cache-Control: no-transform`.

### Mesurer les algorithmes

Node.js fournit gzip, Brotli et (de façon encore expérimentale dans Node.js 24) Zstandard
dans `node:zlib`. Ce script compare les trois sur un fichier :

```js
// compare.js — compare gzip, Brotli et Zstandard sur un fichier
import { readFile } from 'node:fs/promises';
import zlib from 'node:zlib';

const file = process.argv[2];
const data = await readFile(file);

const candidates = {
  'gzip (niveau 6)': () => zlib.gzipSync(data, { level: 6 }),
  'gzip (niveau 9)': () => zlib.gzipSync(data, { level: 9 }),
  'br (qualité 4)': () =>
    zlib.brotliCompressSync(data, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
    }),
  'br (qualité 11)': () =>
    zlib.brotliCompressSync(data, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
    }),
  'zstd (niveau 3)': () =>
    zlib.zstdCompressSync(data, {
      params: { [zlib.constants.ZSTD_c_compressionLevel]: 3 },
    }),
};

console.log(`${file} : ${data.length} octets`);
for (const [label, compress] of Object.entries(candidates)) {
  const start = performance.now();
  const output = compress();
  const ms = performance.now() - start;
  const ratio = ((output.length / data.length) * 100).toFixed(1);
  console.log(`${label.padEnd(16)} ${String(output.length).padStart(7)} octets (${ratio} %) en ${ms.toFixed(1)} ms`);
}
```

Sur un vrai fichier JavaScript, celui d’Express lui-même (version 5.3.0) :

```bash
node compare.js node_modules/express/lib/response.js
```

```text
node_modules/express/lib/response.js : 25089 octets
gzip (niveau 6)     7617 octets (30.4 %) en 2.1 ms
gzip (niveau 9)     7610 octets (30.3 %) en 1.1 ms
br (qualité 4)      7916 octets (31.6 %) en 1.7 ms
br (qualité 11)     6560 octets (26.1 %) en 43.4 ms
zstd (niveau 3)     8253 octets (32.9 %) en 1.1 ms
```

Et sur une photo JPEG de 800 pixels :

```text
public/img/jardin-800.jpg : 29863 octets
gzip (niveau 6)    29678 octets (99.4 %) en 1.9 ms
gzip (niveau 9)    29678 octets (99.4 %) en 1.0 ms
br (qualité 4)     29579 octets (99.0 %) en 1.5 ms
br (qualité 11)    29436 octets (98.6 %) en 147.1 ms
zstd (niveau 3)    29873 octets (100.0 %) en 1.1 ms
```

Les durées varient d’une exécution à l’autre (la première compression inclut un temps de
démarrage), mais les tailles sont stables. Ce qu’on en retient :

- sur du texte, la compression divise la taille par trois à quatre ; les écarts entre
  algorithmes aux réglages rapides sont faibles ;
- Brotli au réglage maximal (11) gagne encore 15 % environ, mais il est **des dizaines de
  fois plus lent** : trop lent pour compresser chaque réponse à la volée, parfait pour
  compresser **une fois**, au moment de la construction ;
- une image JPEG ne gagne rien : la compresser de nouveau gaspille du processeur.

### Où compresser

- **Dans Express** avec `compression()` : simple, suffisant pour une petite application.
  Le middleware utilise Brotli à un réglage rapide (qualité 4) par défaut.
- **Dans le proxy inverse** : si ton application est derrière Caddy (compétence
  déploiement), sa directive `encode` compresse déjà les réponses. Choisis **un seul**
  endroit, pour ne pas faire le travail deux fois ni compliquer le diagnostic.
- **À la construction** : pour les fichiers statiques versionnés, on peut produire à
  l’avance des fichiers `.br` (qualité 11) et `.gz` à côté des originaux. Certains serveurs
  et proxys savent servir directement ces fichiers précompressés ; `express.static` ne le
  fait pas seul.

## Pièges courants

- **Cache long sur un fichier au nom fixe** (`/style.css`, `/app.js`, et surtout le HTML) :
  les visiteurs gardent l’ancienne version, sans moyen de les forcer à l’oublier.
- **Cache long sur des données personnelles** (`public, max-age=…` sur `/api/me`) : un cache
  partagé peut servir le profil d’un utilisateur à un autre. `no-store`.
- **Aucun `Cache-Control`** : les caches appliquent une durée heuristique imprévisible.
- **Confondre `no-cache` et `no-store`** : `no-cache` garde et revalide, `no-store` ne garde
  rien.
- **Supprimer les anciens fichiers versionnés dès la mise en ligne** : un visiteur qui a
  l’ancien HTML ouvert reçoit des `404` en naviguant.
- **Oublier `Vary: Accept-Encoding`** quand on compresse à la main : un cache partagé
  mélange les versions. Le middleware `compression` l’ajoute pour toi.
- **Compresser des images, des polices WOFF2 ou des archives** : aucun gain, du processeur
  perdu.
- **Brotli 11 à la volée** sur chaque requête : le serveur passe son temps à compresser.

## Exercices

### Exercice 1 : auditer des en-têtes

Pour chaque réponse, dis ce qui va se passer chez un visiteur qui revient deux jours plus
tard, puis corrige si nécessaire.

1. `GET /` → `Cache-Control: public, max-age=604800`
2. `GET /assets/app.3f9c2b81d0.js` → `Cache-Control: public, max-age=0`
3. `GET /api/cart` → `Cache-Control: public, max-age=300`
4. `GET /img/logo.svg` → aucun `Cache-Control`, `Last-Modified` d’il y a un an

:::solution
1. Le HTML est frais une semaine : deux jours plus tard, le navigateur l’utilise **sans rien
   demander**. Si une nouvelle version a été mise en ligne entre-temps, le visiteur ne la
   voit pas, ni les nouveaux CSS et JS qu’elle référence. Correction : `no-cache` (avec
   l’`ETag` d’`express.static`), ou un `max-age` de quelques minutes si c’est acceptable.
2. Un fichier versionné revalidé à chaque visite : un aller-retour inutile par fichier.
   Correction : `public, max-age=31536000, immutable`.
3. Un panier est personnel : `public` permet à un cache partagé de le garder et de le
   servir à quelqu’un d’autre, et `max-age=300` affiche un panier vieux de cinq minutes.
   Correction : `no-store`.
4. Sans `Cache-Control`, le navigateur peut calculer une fraîcheur heuristique (par exemple
   10 % d’un an, soit environ 36 jours) : un nouveau logo mettrait des semaines à
   apparaître. Correction : versionner le nom (`logo.a1b2c3d4e5.svg`) et le cache long, ou
   `no-cache` si le nom doit rester fixe.

:::

### Exercice 2 : ajouter les images au script de construction

Modifie `build.js` pour qu’il versionne aussi `src/logo.svg`, référencé dans `index.html`
par `<img src="/logo.svg" width="120" height="40" alt="Jardin partagé">`. Lance la
construction, puis vérifie avec curl l’en-tête `Cache-Control` du logo versionné.

:::solution
Il suffit d’ajouter le fichier à la liste : le remplacement de `/logo.svg` dans le HTML et
l’écriture dans `public/assets/` fonctionnent de la même façon.

```js norun
for (const file of ['style.css', 'app.js', 'logo.svg']) {
```

Après `node build.js`, la sortie affiche une ligne de plus, du type
`logo.svg -> assets/logo.<empreinte>.svg`, et le HTML contient
`<img src="/assets/logo.<empreinte>.svg" …>`. Vérification :

```bash
curl -s -D - -o /dev/null http://localhost:3000/assets/logo.<empreinte>.svg
```

On y lit `Cache-Control: public, max-age=31536000, immutable` et
`Content-Type: image/svg+xml`. Un SVG est du texte : avec
`-H 'Accept-Encoding: br'`, il est compressé s’il dépasse 1 Kio.

Limite à connaître : `html.replace` ne remplace que la **première** occurrence. Si le logo
apparaissait deux fois, il faudrait `replaceAll`. Un outil comme Vite gère tous ces cas.

:::

### Exercice 3 : choisir où et comment compresser

Une application Express sert une API JSON et des fichiers statiques versionnés. Elle est
déployée derrière Caddy, dont le `Caddyfile` contient la directive `encode`. Un collègue
propose d’ajouter `app.use(compression({ level: 9 }))` et de compresser aussi les photos
« pour gagner encore ». Que réponds-tu ?

:::solution
- Caddy compresse déjà les réponses avec `encode` : ajouter `compression()` dans Express
  fait le travail à deux endroits. Il faut en choisir un ; derrière Caddy, c’est
  naturellement lui.
- `level: 9` ne règle que gzip, pour un gain minime : sur `response.js`, 7 610 octets au
  lieu de 7 617 au niveau 6.
- Les photos (JPEG, WebP, AVIF) sont déjà compressées : les recompresser ne fait rien
  gagner (99 à 100 % de la taille d’origine dans nos mesures) et coûte du processeur. Le
  vrai levier pour les images est la leçon 3 : dimensions et format.
- Pour gagner réellement sur les fichiers statiques : précompresser les CSS et JS à la
  construction en Brotli qualité 11 (environ 15 % de moins que la qualité 4 sur notre
  exemple) et les faire servir tels quels, et s’assurer que le cache long évite de les
  retélécharger.

:::

## Récapitulatif

- Pas de `Cache-Control` = fraîcheur heuristique imprévisible ; `max-age=0` partout = un
  aller-retour par fichier ; `max-age` long sur un nom fixe = mises à jour invisibles.
- **Noms versionnés** par empreinte du contenu (`style.823768994f.css`) : cache d’un an
  avec `public, max-age=31536000, immutable`. Le **HTML** reste en `no-cache` avec `ETag`
  et renvoie `304` tant qu’il n’a pas changé. Les API personnelles en `no-store`.
- Avec Express 5 : un `express.static` monté sur `/assets` avec `maxAge: '1y'` et
  `immutable: true`, un autre avec `setHeaders` pour le reste.
- **Compression** : `Accept-Encoding` → `Content-Encoding` + `Vary: Accept-Encoding`.
  Middleware `compression` (br ou gzip, seuil de 1 Kio, types compressibles seulement) ou
  proxy inverse, un seul des deux. Brotli 11 à la construction, pas à la volée. Zstandard
  progresse dans les navigateurs mais reste expérimental dans `node:zlib`.
- Ne compresse pas ce qui l’est déjà : images, WOFF2, vidéos.
