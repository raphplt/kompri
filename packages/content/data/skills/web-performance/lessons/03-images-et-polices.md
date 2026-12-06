---
title: Optimiser les images et les polices
summary: Servir des images légères, aux bonnes dimensions et chargées au bon moment, et des polices qui n’empêchent pas de lire.
durationMinutes: 70
sources:
  - title: MDN — Guide des types et formats de fichiers image
    url: https://developer.mozilla.org/fr/docs/Web/Media/Guides/Formats/Image_types
  - title: MDN — Attribut fetchpriority
    url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/fetchpriority
  - title: MDN — font-display
    url: https://developer.mozilla.org/fr/docs/Web/CSS/Reference/At-rules/@font-face/font-display
  - title: MDN — rel=preload
    url: https://developer.mozilla.org/fr/docs/Web/HTML/Reference/Attributes/rel/preload
---

Sur le laboratoire de la leçon précédente, une seule photo représentait plus de 90 % des
octets téléchargés et faisait attendre le LCP 18 secondes en conditions mobiles simulées.
C’est le cas le plus courant sur le Web : les **images** sont presque toujours les plus
grosses ressources d’une page, et l’image principale est très souvent l’élément LCP.
Juste derrière viennent les **polices web**, qui peuvent rendre le texte invisible pendant
leur chargement.

Cette leçon traite les deux. Tu sais déjà, grâce à la compétence sur la mise en page
adaptative, empêcher une image de déborder, proposer plusieurs tailles avec `srcset` et
`sizes`, changer de format avec `<picture>` et différer les images lointaines avec
`loading="lazy"`. Nous partons de là pour répondre à trois questions : quel **poids**,
quelles **dimensions**, et **quand** charger.

## Le poids : choisir le format et la compression

### Les formats

| Format | Compression                        | Usage conseillé                                                    |
| ------ | ---------------------------------- | ------------------------------------------------------------------ |
| JPEG   | avec perte                         | Photos ; lu partout, sert de solution de secours                   |
| PNG    | sans perte                         | Captures d’écran, images avec transparence et aplats ; lourd pour une photo |
| WebP   | avec ou sans perte, transparence   | Photos et illustrations ; en général plus léger que JPEG et PNG    |
| AVIF   | avec ou sans perte, transparence   | Photos ; souvent très efficace, encodage plus lent                 |
| SVG    | vectoriel (texte XML)              | Logos, icônes, schémas : net à toutes les tailles, souvent minuscule |
| GIF    | sans perte, 256 couleurs           | À éviter : une animation pèse bien moins en vidéo (`<video>` muette en boucle) |

WebP et AVIF sont lus par les versions actuelles des principaux navigateurs. On les propose
quand même dans un `<picture>`, avec un JPEG en dernier recours, pour les navigateurs plus
anciens.

La **compression avec perte** a un réglage de **qualité**. Une photo destinée au Web
n’a pas besoin de la qualité maximale d’un appareil : entre 70 et 80 en JPEG, la différence
est en général invisible à l’œil à taille d’affichage, pour un fichier bien plus léger.
Il n’existe pas de valeur universelle : compare toujours le résultat **à l’œil**, à la
taille où l’image sera affichée.

### Produire les variantes avec Node.js

On ne prépare pas ces fichiers à la main. La bibliothèque `sharp` redimensionne et
convertit des images depuis Node.js (`npm install sharp`) :

```js
// make-images.mjs — produit les variantes d’une photo pour srcset et <picture>
import { mkdir, stat } from 'node:fs/promises';
import sharp from 'sharp';

const source = 'src-img/jardin.jpg';
const widths = [400, 800, 1200, 1600];
const outDir = 'public/img';

await mkdir(outDir, { recursive: true });

const original = await stat(source);
console.log(`original : ${(original.size / 1024).toFixed(0)} Kio`);

for (const width of widths) {
  const resized = sharp(source).resize({ width });
  const outputs = [
    [`jardin-${width}.jpg`, resized.clone().jpeg({ quality: 75, mozjpeg: true })],
    [`jardin-${width}.webp`, resized.clone().webp({ quality: 75 })],
    [`jardin-${width}.avif`, resized.clone().avif({ quality: 50 })],
  ];
  const sizes = [];
  for (const [name, pipeline] of outputs) {
    const info = await pipeline.toFile(`${outDir}/${name}`);
    sizes.push(`${name.split('.').pop()} ${(info.size / 1024).toFixed(0)} Kio`);
  }
  console.log(`${String(width).padStart(4)} px : ${sizes.join(' | ')}`);
}
```

```bash
node make-images.mjs
```

Sortie obtenue avec la photo de test du laboratoire (3000 × 2000 pixels) :

```text
original : 3303 Kio
 400 px : jpg 9 Kio | webp 6 Kio | avif 6 Kio
 800 px : jpg 29 Kio | webp 18 Kio | avif 19 Kio
1200 px : jpg 57 Kio | webp 34 Kio | avif 37 Kio
1600 px : jpg 95 Kio | webp 56 Kio | avif 60 Kio
```

- `resize({ width })` garde les proportions ; `clone()` permet de réutiliser le même
  redimensionnement pour trois formats.
- Les réglages de qualité ne se comparent pas d’un format à l’autre : `quality: 50` en
  AVIF ne veut pas dire « moitié moins bien » qu’un JPEG à 50.
- Sur cette photo, WebP et AVIF font gagner environ 40 % par rapport au JPEG, et AVIF
  n’est **pas** plus léger que WebP. Sur une autre photo, avec d’autres réglages, le
  classement peut changer : c’est pour cela qu’on mesure au lieu de croire un tableau.
- Surtout : la variante de 800 pixels pèse **cent fois moins** que l’original. Le premier
  gain, et de loin le plus important, vient des **dimensions**.

Les outils de construction (Vite et ses extensions, les frameworks comme Next.js) ou les
services d’images en ligne font ce travail automatiquement. Le principe reste le même.

## Les dimensions : envoyer ce qui sera affiché

Un écran affiche des **pixels physiques**. Une image affichée sur 380 pixels CSS, sur un
téléphone dont le rapport de pixels (*device pixel ratio*, ou DPR) vaut 1,75, occupe
380 × 1,75 = 665 pixels physiques. Une image de 800 pixels de large suffit ; une de 3000
pixels gaspille l’essentiel de ses octets, et le navigateur doit en plus la **décoder** et
la réduire, ce qui coûte du temps sur le fil principal.

C’est le rôle de `srcset` et `sizes`, que tu connais. Combinés avec `<picture>` pour le
format, cela donne la version corrigée du laboratoire :

```html
<picture>
  <source type="image/avif"
    srcset="/img/jardin-400.avif 400w, /img/jardin-800.avif 800w, /img/jardin-1200.avif 1200w, /img/jardin-1600.avif 1600w"
    sizes="(min-width: 60rem) 58rem, calc(100vw - 2rem)">
  <source type="image/webp"
    srcset="/img/jardin-400.webp 400w, /img/jardin-800.webp 800w, /img/jardin-1200.webp 1200w, /img/jardin-1600.webp 1600w"
    sizes="(min-width: 60rem) 58rem, calc(100vw - 2rem)">
  <img class="hero"
    src="/img/jardin-800.jpg"
    srcset="/img/jardin-400.jpg 400w, /img/jardin-800.jpg 800w, /img/jardin-1200.jpg 1200w, /img/jardin-1600.jpg 1600w"
    sizes="(min-width: 60rem) 58rem, calc(100vw - 2rem)"
    width="1600" height="1067"
    fetchpriority="high"
    alt="Vue d’ensemble du jardin">
</picture>
```

- Chaque `<source>` répète `srcset` **et** `sizes` : ils ne s’héritent pas de l’`<img>`.
- `sizes` décrit la largeur réelle d’affichage. La feuille de style corrigée ajoute
  `box-sizing: border-box` à `main` : il mesure alors au plus 60rem, marge intérieure de
  1rem comprise de chaque côté, et l’image occupe 58rem sur un grand écran, la largeur de
  la fenêtre moins 2rem sinon. (Avec la feuille de `slow.css`, sans cette règle, l’image
  occuperait 60rem sur un grand écran : `sizes` doit suivre ton CSS réel.) Un `sizes` faux
  pousse le navigateur à choisir une image trop grande ou trop petite.
- `width` et `height` donnent les **proportions** et évitent le décalage de mise en page
  (leçon 6).

Dans Chromium, avec une fenêtre de 412 pixels et un DPR de 1,75, cette page télécharge
`jardin-800.avif` : 19 Kio au lieu de 3,3 Mo.

## Le moment : prioriser l’image LCP, différer le reste

### Le navigateur décide d’une priorité

Le navigateur ne télécharge pas tout en même temps : il attribue une **priorité** à chaque
requête. Les feuilles de style de `<head>` sont prioritaires ; les images démarrent en
priorité basse (ou moyenne pour les toutes premières images d’une page dans les versions
récentes de Chromium), puis montent quand le navigateur constate, après la mise en page,
qu’elles sont visibles. Voici l’ordre des requêtes relevé dans Chromium (fenêtre de 412 pixels, sans
cache) :

```text
slow.html : ordre des requêtes et priorité initiale
  slow.html             Highest
  slow.css              Highest
  heavy-widget.js       High
  slow-app.js           High
  inter-full.woff2      Highest
  jardin-original.jpg   Low, relevée ensuite à High

final.html : ordre des requêtes et priorité initiale
  final.html            Highest
  inter-latin.woff2     High
  final.css             Highest
  final-app.js          Low
  jardin-800.avif       High
```

Sur `slow.html`, la photo est demandée **en dernier**, plus de 400 ms après les autres
ressources (le script bloquant et `loading="lazy"` la retardent), et en priorité basse. Sur
`final.html`, elle part **dès la lecture du HTML**, en priorité haute.

### `fetchpriority="high"` sur l’image LCP

L’attribut `fetchpriority` (`high`, `low` ou `auto`) donne un **indice** au navigateur. Sur
l’image principale, `fetchpriority="high"` la fait partir en priorité haute sans attendre
la mise en page. Il est pris en charge par Chrome (101+), Safari (17.2+) et Firefox (132+) ;
les autres navigateurs l’ignorent sans dommage.

Utilise-le avec parcimonie : si tout est prioritaire, rien ne l’est. Une ou deux images par
page, celles qui sont visibles dès l’arrivée. À l’inverse, `fetchpriority="low"` peut
servir pour les images d’un carrousel qui ne sont pas encore affichées.

### Jamais `loading="lazy"` sur l’image LCP

`loading="lazy"` demande au navigateur d’attendre de savoir si l’image est proche de la
zone visible : le préchargeur (voir plus bas) l’ignore, et la requête ne part qu’une fois
l’élément créé par l’analyseur et sa position connue. Pour une image en bas de page,
c’est parfait. Pour l’image principale, c’est un retard à coup sûr inutile, et souvent
important : sur `slow.html`, elle part après le script bloquant au lieu de partir dès
l’arrivée du HTML (voir l’ordre des requêtes ci-dessus). Règle pratique :
`loading="lazy"` pour tout ce qui est sous la ligne de flottaison, jamais pour ce qui est
visible à l’ouverture. Il fonctionne aussi sur les `<iframe>` (vidéos intégrées, cartes),
qui sont souvent très lourdes.

### Une image LCP doit être visible dans le HTML

Le préchargeur du navigateur (*preload scanner*) parcourt le HTML dès son arrivée pour
lancer les téléchargements, avant même l’exécution des scripts. Il ne voit pas :

- une image de fond déclarée dans un fichier CSS (il faut d’abord télécharger et lire ce
  fichier) ;
- une image insérée par JavaScript (il faut d’abord exécuter le script) ;
- une image dont l’adresse est dans un attribut comme `data-src`, remplacé plus tard par un
  script de chargement différé « maison ».

Quand l’image principale doit rester un fond CSS, annonce-la dans `<head>` avec un
**préchargement** :

```html
<link rel="preload" as="image" href="/img/jardin-800.jpg" fetchpriority="high">
<link rel="stylesheet" href="/css/bg.css">
```

```css
.hero-bg {
  aspect-ratio: 3 / 2;
  background-image: url('/img/jardin-800.jpg');
  background-size: cover;
}
```

Ordre des requêtes relevé dans Chromium, avec le même script bloquant de 400 ms que le
laboratoire :

```text
sans préchargement :  jardin-800.jpg demandée à +421 ms, priorité Low
avec préchargement :  jardin-800.jpg demandée à +7 ms, priorité High
```

L’image n’est téléchargée qu’une fois : la feuille de style réutilise la réponse
préchargée, car l’URL est identique. Pour une image adaptative, `<link rel="preload">`
accepte aussi `imagesrcset` et `imagesizes`, qui jouent le rôle de `srcset` et `sizes`.

:::warning[Le préchargement n’est pas gratuit]
Chaque `rel="preload"` passe devant d’autres ressources. Précharger une ressource qui
n’est pas utilisée tout de suite (ou dont l’URL ne correspond pas exactement) gaspille de
la bande passante au pire moment ; Chromium l’indique alors dans la console par un
avertissement « was preloaded using link preload but not used ». Réserve-le à l’image LCP
et à une ou deux polices critiques.

:::

## Les polices web

### Pourquoi elles posent problème

Une police déclarée avec `@font-face` n’est téléchargée que lorsque le navigateur sait
qu’elle **sert** : il lui faut le HTML, la feuille de style **et** un texte qui l’utilise.
Elle est donc découverte tard. En attendant, que faire du texte ? La plupart des
navigateurs le rendent **invisible** pendant quelques secondes au plus (on parle de *FOIT*,
*Flash Of Invisible Text*), puis affichent une police de secours.

Tu l’as observé dans la leçon précédente : sur `slow.html`, le premier candidat LCP était
le bouton, parce que le titre et le paragraphe restaient invisibles en attendant Inter.
Le LCP du texte attend la police.

### `font-display` : que faire en attendant

Le descripteur `font-display` de `@font-face` choisit la stratégie. La norme CSS Fonts
découpe l’attente en périodes : **blocage** (texte invisible), **échange** (texte en police
de secours, remplacé dès que la police arrive), puis **échec** (la police de secours reste).

| Valeur     | Blocage                    | Échange              | Effet                                                            |
| ---------- | -------------------------- | -------------------- | ---------------------------------------------------------------- |
| `auto`     | au choix du navigateur     | au choix             | En pratique souvent proche de `block`                             |
| `block`    | court (3 s recommandées)   | infini               | Texte invisible jusqu’à 3 s : à réserver à de petits textes indispensables (icônes en police) |
| `swap`     | extrêmement court (≤ 100 ms) | infini             | Texte lisible tout de suite, remplacé quand la police arrive     |
| `fallback` | extrêmement court          | court (3 s recommandées) | Comme `swap`, mais une police trop tardive n’est plus appliquée |
| `optional` | aucun ou presque (au choix du navigateur) | aucun | La police n’est utilisée que si elle est disponible pour le premier affichage du texte ; sinon, la police de secours reste jusqu’au bout |

Les durées sont celles **recommandées** par la norme ; chaque navigateur les fixe.

- `swap` affiche le texte immédiatement, puis le redessine dans la bonne police. Le prix :
  un changement de police visible, qui peut décaler la mise en page (leçon 6). En pratique,
  c’est la valeur la plus répandue, y compris pour le texte courant ; la norme, elle, la
  recommande plutôt pour de courts textes (un titre, un nom de marque) et conseille
  `fallback` ou `optional` pour le texte courant.
- `optional` est le meilleur choix pour la stabilité quand la police est un simple
  agrément : la norme précise qu’une police `optional` ne doit **jamais** faire « sauter »
  la page. À la première visite sur une connexion lente, le visiteur verra la police de
  secours ; le navigateur peut continuer à télécharger la police, qui sera alors en cache
  et utilisée aux visites suivantes.

### Précharger la police critique

Pour qu’une police indispensable arrive plus tôt, précharge-la :

```html
<link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
```

- `as="font"` indique le type de ressource (et donc sa priorité) ;
- `type="font/woff2"` permet à un navigateur qui ne connaîtrait pas ce format de l’ignorer ;
- `crossorigin` est **obligatoire**, même pour une police servie par ton propre domaine :
  les polices sont toujours demandées en mode CORS, et le préchargement doit utiliser le
  même mode pour être réutilisé.

Sans `crossorigin`, la police est téléchargée **deux fois**. Résultat relevé dans
Chromium sur `final.html`, attribut retiré :

```text
requêtes de police : 2 (inter-latin.woff2, inter-latin.woff2)
warning: A preload for 'http://localhost:3000/fonts/inter-latin.woff2' is found, but is not used because the request credentials mode does not match. Consider taking a look at crossorigin attribute.
```

Ne précharge qu’une ou deux polices : celles du texte visible à l’ouverture.

### WOFF2 et sous-ensembles

**WOFF2** est un format de police compressé (avec Brotli) pris en charge par tous les
navigateurs actuels ; tu n’as plus besoin de fournir TTF, EOT ou WOFF en secours.

Une police complète contient souvent des milliers de glyphes : latin étendu, grec,
cyrillique, symboles. Un site en français n’en utilise qu’une petite partie. Le
**sous-ensemble** (*subset*) ne garde que les caractères utiles. L’outil `pyftsubset`, de
la bibliothèque Python fontTools (`pip install fonttools brotli`), le fait en une
commande :

```bash
pyftsubset Inter-Regular.otf \
  --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212" \
  --layout-features='kern,liga,calt' \
  --flavor=woff2 \
  --output-file=public/fonts/inter-latin.woff2
```

Tailles obtenues avec Inter Regular (2 926 glyphes) :

| Fichier                         | Taille    |
| ------------------------------- | --------- |
| `Inter-Regular.otf` d’origine   | 591 Kio   |
| WOFF2 complet                   | 164 Kio   |
| WOFF2, sous-ensemble latin      | 21 Kio    |

La plage `U+0000-00FF` couvre l’ASCII et le Latin-1 (é, è, à, ç, «, », espace insécable),
`U+0152-0153` les ligatures Œ et œ, `U+2000-206F` la ponctuation générale (apostrophe
typographique ’, tirets, points de suspension, espace fine), `U+20AC` le symbole €.
Vérifie toujours que les caractères de **ton** contenu sont inclus : un caractère absent est
dessiné avec la police de secours, au milieu du mot.

Déclare la plage couverte avec `unicode-range` :

```css
@font-face {
  font-family: 'Inter';
  src: url('/fonts/inter-latin.woff2') format('woff2');
  font-display: swap;
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F,
    U+20AC, U+2122, U+2212;
}
```

Le navigateur ne télécharge un fichier que si la page contient au moins un caractère de sa
plage. On peut ainsi découper une police en plusieurs fichiers (latin, latin étendu,
cyrillique…) dont seuls les utiles sont téléchargés : c’est ce que font les services de
polices en ligne.

### Moins de polices, c’est plus rapide

- Chaque graisse et chaque style (normal, gras, italique) est un fichier. Quatre graisses
  et leurs italiques font huit fichiers : limite-toi à ce que le design utilise vraiment.
- Une **police variable** regroupe toutes les graisses dans un seul fichier, souvent plus
  léger que trois fichiers séparés.
- La **pile de polices système** (`font-family: system-ui, sans-serif;`) ne télécharge
  rien : c’est la police du système d’exploitation. Pour une interface, c’est souvent
  suffisant.
- Héberger les polices sur **ton** domaine évite une connexion supplémentaire vers un
  autre serveur. Si tu utilises un service externe, `<link rel="preconnect" href="…">`
  vers son domaine fait gagner le temps d’établir la connexion.

## Pièges courants

- **Servir la photo de l’appareil** redimensionnée en CSS : le navigateur télécharge et
  décode des millions de pixels inutiles.
- **`loading="lazy"` sur l’image principale** : elle part en dernier.
- **Image LCP en fond CSS ou insérée par JavaScript** sans préchargement : découverte
  tardive.
- **`fetchpriority="high"` partout** : il n’y a plus de priorité.
- **Oublier `sizes`** avec des descripteurs `w` : le navigateur suppose 100vw et prend une
  image trop grande pour une colonne étroite.
- **Précharger une police sans `crossorigin`** : double téléchargement.
- **Sous-ensemble trop agressif** : l’apostrophe typographique, les guillemets français ou
  « œ » apparaissent dans une autre police.
- **Huit fichiers de police** pour un texte qui n’en utilise que deux.

## Exercices

### Exercice 1 : corriger une fiche produit

Cette fiche produit a un LCP de 6 secondes sur mobile. L’image principale s’affiche en
largeur pleine sur mobile, et sur 600 pixels CSS au plus à partir de 50rem. Le fichier
`teapot.png` fait 4000 × 3000 pixels et pèse 9 Mo. Les avis clients sont tout en bas de la
page.

```html
<main>
  <img src="/img/teapot.png" loading="lazy" alt="Théière en fonte noire">
  <h1>Théière en fonte</h1>
  <p>…</p>
  <section class="reviews">
    <img src="/img/avatar-ada.png" alt="Ada">
    <img src="/img/avatar-alan.png" alt="Alan">
  </section>
</main>
```

Réécris le HTML et indique quels fichiers produire.

:::solution
Fichiers à produire (par exemple avec `sharp`) : `teapot-600.webp`, `teapot-1200.webp`
(et éventuellement 900 et 1800 pour les écrans très denses), plus les mêmes en JPEG pour
le secours. Une photo n’a rien à faire en PNG ; les avatars peuvent aussi passer en WebP à
leur taille d’affichage.

```html
<main>
  <picture>
    <source type="image/webp"
      srcset="/img/teapot-600.webp 600w, /img/teapot-1200.webp 1200w"
      sizes="(min-width: 50rem) 600px, 100vw">
    <img src="/img/teapot-600.jpg"
      srcset="/img/teapot-600.jpg 600w, /img/teapot-1200.jpg 1200w"
      sizes="(min-width: 50rem) 600px, 100vw"
      width="1200" height="900"
      fetchpriority="high"
      alt="Théière en fonte noire">
  </picture>
  <h1>Théière en fonte</h1>
  <p>…</p>
  <section class="reviews">
    <img src="/img/avatar-ada.webp" width="48" height="48" loading="lazy" alt="Ada">
    <img src="/img/avatar-alan.webp" width="48" height="48" loading="lazy" alt="Alan">
  </section>
</main>
```

Justification : l’image principale est l’élément LCP probable, donc pas de `lazy`, une
priorité haute et un poids divisé par cent ou plus ; `width` et `height` (rapport 4/3)
réservent la place. Les avatars, en bas de page, sont différés et ont des dimensions.

:::

### Exercice 2 : la police invisible

Un site déclare sa police ainsi, sans aucun préchargement, et son titre `<h1>` est
l’élément LCP :

```css
@font-face {
  font-family: 'Brand';
  src: url('/fonts/brand.ttf');
}

h1 {
  font-family: 'Brand', serif;
}
```

Explique pourquoi le LCP est mauvais sur mobile, puis propose une version corrigée (CSS et
HTML) en expliquant chaque changement. Le site est uniquement en français.

:::solution
Problèmes : la police n’est découverte qu’après le HTML et le CSS ; sans `font-display`,
le navigateur peut garder le titre **invisible** jusqu’à environ 3 secondes, ce qui retarde
le LCP ; le format TTF n’est pas compressé et la police contient sans doute bien plus de
caractères que nécessaire.

```html
<link rel="preload" href="/fonts/brand-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/style.css">
```

```css
@font-face {
  font-family: 'Brand';
  src: url('/fonts/brand-latin.woff2') format('woff2');
  font-display: swap;
  unicode-range: U+0000-00FF, U+0152-0153, U+2000-206F, U+20AC;
}

h1 {
  font-family: 'Brand', serif;
}
```

- **WOFF2 + sous-ensemble latin** (avec `pyftsubset`) : un fichier beaucoup plus petit ;
  vérifier que les caractères du site (accents, œ, guillemets, apostrophe ’) sont inclus.
- **`font-display: swap`** : le titre est affiché tout de suite en police de secours, le
  LCP n’attend plus la police. Si le changement de police décale trop la page, envisager
  `optional` ou une police de secours ajustée (leçon 6).
- **`preload` avec `crossorigin`** : la police part dès la lecture du HTML ; sans
  `crossorigin`, elle serait téléchargée deux fois.

:::

### Exercice 3 : prévoir la priorité

Pour chacune de ces images, dis si elle doit porter `loading="lazy"`, `fetchpriority="high"`
ou rien de particulier, et justifie : (a) le logo SVG de l’en-tête, 2 Kio ; (b) la grande
photo de la page d’accueil, visible à l’ouverture ; (c) les 24 vignettes d’une galerie qui
commence sous la ligne de flottaison ; (d) la deuxième image d’un carrousel, cachée au
départ ; (e) une image de fond CSS qui est l’élément LCP.

:::solution
(a) Rien : il est petit et visible ; `lazy` le retarderait pour rien, et `high` le ferait
concurrencer l’image principale, la seule qui mérite cette priorité. (b) `fetchpriority="high"`, surtout pas `lazy` : c’est
l’élément LCP. (c) `loading="lazy"` : elles ne servent que si l’utilisateur défile, et
chacune avec `width` et `height`. (d) `fetchpriority="low"`, ou `loading="lazy"` si elle est
placée hors de la zone visible : elle ne doit pas concurrencer la première image. (e) Un
`<link rel="preload" as="image" fetchpriority="high">` dans `<head>`, avec exactement la même URL que dans le CSS ; mieux
encore, la transformer en `<img>` si le design le permet.

:::

## Récapitulatif

- Les images sont généralement les plus grosses ressources : **dimensions** adaptées
  d’abord (pixels CSS × DPR), **format** moderne (WebP, AVIF) avec JPEG en secours dans un
  `<picture>`, **qualité** réglée à l’œil. `sharp` produit les variantes.
- L’image LCP : présente dans le HTML, **jamais** `loading="lazy"`, `fetchpriority="high"`,
  `width` et `height`. En fond CSS, un `<link rel="preload" as="image">`.
- `loading="lazy"` pour tout ce qui est sous la ligne de flottaison, `<iframe>` compris.
- Polices : découvertes tard, texte invisible par défaut. `font-display: swap` (lisible
  tout de suite) ou `optional` (stable) ; `preload` avec `crossorigin` pour la police
  critique ; WOFF2 ; sous-ensemble avec `unicode-range` ; peu de fichiers ; polices système
  quand c’est possible.
