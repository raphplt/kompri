---
title: Reproduire, réduire, formuler des hypothèses
summary: Transformer un signalement vague en cas minimal reproductible, isoler la cause par comparaison et par bissection, rendre déterministe un bug intermittent et garder une trace de l’enquête.
durationMinutes: 55
sources:
  - title: MDN — Array.prototype.sort()
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Array/sort
  - title: MDN — Intl.NumberFormat
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat
---

## « Chez moi, ça marche »

Un message arrive : « Le tri par prix du catalogue est cassé. » Tu ouvres le catalogue, tu
cliques sur « Trier par prix »… et tout est dans l’ordre. Que faire ? Répondre « chez moi, ça
marche » ne règle rien : le bug existe chez quelqu’un, dans **certaines conditions** que tu
ne réunis pas encore.

Cette leçon couvre les étapes 2 à 5 de la boucle de débogage : **reproduire** le bug à coup
sûr, le **réduire** au plus petit cas possible, **formuler des hypothèses** et les **tester**
une par une. C’est la partie la plus méthodique du débogage, et celle qui fait gagner le plus
de temps.

## Reproduire

Un bug qu’on ne sait pas reproduire ne peut pas être corrigé avec certitude : comment savoir
qu’il a disparu ? La première tâche est donc d’obtenir des **étapes de reproduction** : une
recette qui, suivie à la lettre, déclenche le bug à chaque fois.

Un bon signalement contient :

```text
Titre      : le tri par prix place 12,00 € avant 3,80 €
Étapes     : 1. ouvrir /catalogue?categorie=boissons
             2. cliquer sur « Trier par prix croissant »
Attendu    : 3,80 €, 4,50 €, 12,00 €
Obtenu     : 12,00 €, 3,80 €, 4,50 €
Fréquence  : à chaque fois dans « boissons », jamais dans « viennoiseries »
Environnement : Firefox à jour, Windows ; même résultat dans Chrome
Depuis quand : remarqué ce matin
```

Chaque ligne est un indice. « Attendu » et « Obtenu » définissent le bug sans ambiguïté.
« Jamais dans viennoiseries » est précieux : quelque chose **diffère** entre les deux
catégories. « Même résultat dans Chrome » écarte une piste propre à un navigateur.

Quand le signalement est incomplet, c’est à toi de compléter, en posant des questions
précises ou en essayant des variantes : autre navigateur, autres données, autre compte,
navigation privée (qui écarte le cache et les extensions). Note **chaque** essai et son
résultat : tu t’en serviras pour comparer.

## Réduire à un cas minimal

Une fois le bug reproduit, on retire tout ce qui n’est pas nécessaire pour le déclencher :
l’interface, le réseau, la base de données, les autres fonctions. Le but est un **cas
minimal** : quelques lignes, exécutables seules, qui montrent encore le bug.

Pour le tri, on repère la fonction appelée par le bouton, on copie les prix de la catégorie
« boissons » et on les essaie directement dans Node.js :

```js
// sort-prices.js — les prix sont en centimes
console.log([450, 1200, 380].sort());
console.log([450, 380, 990].sort());
```

```text
[ 1200, 380, 450 ]
[ 380, 450, 990 ]
```

Deux lignes suffisent à reproduire le bug, sans navigateur ni serveur. Mieux : la deuxième
ligne fonctionne. Le cas minimal permet maintenant de **comparer**.

### Comparer ce qui marche et ce qui ne marche pas

| Données          | Résultat | Remarque                          |
| ---------------- | -------- | --------------------------------- |
| `[450, 380, 990]`  | juste    | tous les prix ont 3 chiffres      |
| `[450, 1200, 380]` | faux     | un prix a 4 chiffres              |

La différence entre les deux cas est le nombre de chiffres. Cela suggère une hypothèse :
**« `sort()` compare les nombres comme du texte. »** Si c’est vrai, `'1200'` passe avant
`'380'` parce que le caractère `'1'` vient avant `'3'`, exactement comme « abricot » avant
« cerise ». Et on peut le vérifier avec un cas encore plus petit :

```js
console.log([9, 10].sort());
```

```text
[ 10, 9 ]
```

L’hypothèse est confirmée : sans fonction de comparaison, `sort()` convertit les éléments en
chaînes et les trie dans l’ordre des caractères. C’est le comportement **défini par la
norme**, pas un bug du moteur. La correction passe une fonction de comparaison :

```js
console.log([450, 1200, 380].sort((a, b) => a - b));
```

```text
[ 380, 450, 1200 ]
```

La comparaison est une technique très générale. Ça marche hier et pas aujourd’hui ? Compare
les deux versions du code (`git diff`, ou `git bisect` pour retrouver le commit fautif,
voir la dernière leçon). Ça marche sur ton poste et pas en production ? Compare les versions
de Node.js, les variables d’environnement, les données. Ça marche pour Léa et pas pour Sam ?
Compare leurs comptes, leurs navigateurs, leurs données. Le bug est dans la différence.

### Rendre l’invisible visible

Parfois, deux valeurs **semblent** identiques et ne se comportent pas pareil. Un
utilisateur signale : « Quand je tape le prix, ça marche ; quand je copie le prix affiché
sur la page et que je le colle, le montant est faux. » L’affichage de la page est produit
par `Intl.NumberFormat`, le formateur de nombres intégré à JavaScript :

```js
// invisible.js
const typed = '1 200,00 €';
const copied = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(1200);

console.log(typed, copied, typed === copied);
console.log([...typed].map((char) => char.codePointAt(0).toString(16)).join(' '));
console.log([...copied].map((char) => char.codePointAt(0).toString(16)).join(' '));
```

```text
1 200,00 € 1 200,00 € false
31 20 32 30 30 2c 30 30 20 20ac
31 202f 32 30 30 2c 30 30 a0 20ac
```

À l’écran, les deux textes sont identiques. Le code de chaque caractère, en hexadécimal,
révèle la différence : le formateur français utilise une **espace fine insécable** (`202f`)
comme séparateur de milliers et une **espace insécable** (`a0`) avant le symbole, là où le
clavier produit une espace ordinaire (`20`). Un code qui retire seulement les espaces
ordinaires échoue sur le texte collé.

Pour rendre visible ce que l’affichage cache :

| Doute                                   | Outil                                                         |
| --------------------------------------- | ------------------------------------------------------------- |
| quel est le type de cette valeur ?      | `typeof value`, `Array.isArray(value)`                        |
| y a-t-il des espaces ou des guillemets ? | `JSON.stringify(value)` affiche une chaîne entre guillemets, avec `\n` et `\t` visibles |
| quels caractères exactement ?           | `[...text].map((char) => char.codePointAt(0).toString(16))`   |
| ces deux objets sont-ils le même ?      | `a === b` (même objet en mémoire, pas seulement même contenu) |

`console.log('4,50')` et `console.log(4.5)` se ressemblent ; `typeof` et `JSON.stringify`
font immédiatement la différence entre une chaîne et un nombre.

## Bissection dans le code

Quand le programme est une suite d’étapes, on peut chercher l’étape fautive par
**dichotomie** : regarder l’état des données **au milieu**, puis dans la moitié fautive, et
ainsi de suite. Avec 8 étapes, 3 observations suffisent.

```js
// sales-report.js
const csv = `produit;quantité;prix
Café;2;4,50
Thé vert;1;3,80
Croissant;3;1,20`;

function parseLines(text) {
  return text.trim().split('\n').slice(1).map((line) => line.split(';'));
}

function toRecords(rows) {
  return rows.map(([name, quantity, price]) => ({
    name,
    quantity: Number(quantity),
    priceCents: Math.round(Number(price) * 100),
  }));
}

function addTotals(records) {
  return records.map((record) => ({ ...record, totalCents: record.quantity * record.priceCents }));
}

function formatReport(records) {
  const grandTotal = records.reduce((sum, record) => sum + record.totalCents, 0);
  const lines = records.map((record) => `${record.name.padEnd(10)} ${(record.totalCents / 100).toFixed(2)} €`);
  return [...lines, `${'Total'.padEnd(10)} ${(grandTotal / 100).toFixed(2)} €`].join('\n');
}

console.log(formatReport(addTotals(toRecords(parseLines(csv)))));
```

```text
Café       NaN €
Thé vert   NaN €
Croissant  NaN €
Total      NaN €
```

Quatre étapes. On observe le milieu, après `toRecords`, en ajoutant temporairement :

```js norun
const rows = parseLines(csv);
const records = toRecords(rows);
console.log(records[0]);
```

```text
{ name: 'Café', quantity: 2, priceCents: NaN }
```

Le `NaN` existe déjà : le défaut est dans la **première moitié**. On regarde alors
`console.log(rows[0])` :

```text
[ 'Café', '2', '4,50' ]
```

Les lignes sont bien découpées : la faute est dans `toRecords`, et le prix `'4,50'`, avec sa
virgule, est un suspect évident. Vérification : `Number('4,50')` vaut `NaN`, car JavaScript
attend un point décimal. Correction ciblée dans `toRecords` :
`Number(price.replace(',', '.'))`. Deux observations ont suffi, sans lire le reste du code.

La même idée s’applique à du code qui n’est pas un enchaînement de fonctions : quand une page
plante au démarrage après dix initialisations, **mets en commentaire la moitié** des
appels ; si le problème persiste, il est dans l’autre moitié, sinon dans celle-ci. Attention
aux dépendances : une étape commentée peut en faire échouer une autre pour une raison sans
rapport. Et la même idée appliquée à l’**historique** du code s’appelle `git bisect`.

## Formuler et tester une hypothèse

Une hypothèse utile est une phrase **vérifiable** : elle prédit ce que tu observeras si
elle est vraie. La forme la plus pratique : « Si la cause est X, alors en faisant Y, je dois
observer Z. »

| Hypothèse vague                  | Hypothèse vérifiable                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| « Le tri bugue. »                | « Si `sort()` compare des chaînes, alors `[9, 10].sort()` donne `[10, 9]`. »          |
| « Le serveur ne reçoit pas les données. » | « Si le corps n’est pas envoyé en JSON, alors l’onglet Réseau montre un autre `Content-Type`. » |
| « Ça vient du cache. »           | « Si c’est le cache, alors en navigation privée le bug disparaît. »                  |

Trois règles pour les tester :

1. **Un seul changement à la fois.** Si tu modifies trois choses et que le bug disparaît, tu
   ne sais pas laquelle a compté, ni si les deux autres ont cassé autre chose.
2. **Annule l’expérience avant la suivante.** Une modification qui n’a rien changé n’est pas
   la bonne : retire-la. `git diff` montre ce qui a changé depuis le dernier commit,
   `git restore fichier.js` annule les modifications d’un fichier.
3. **Une hypothèse réfutée est un progrès.** Elle élimine une piste. Note-la pour ne pas la
   réexplorer dans une heure.

Préfère les hypothèses **faciles à vérifier** d’abord, et celles qui expliquent **tous** les
indices : une hypothèse qui explique le bug dans « boissons » mais pas son absence dans
« viennoiseries » est incomplète.

## Les bugs intermittents

Un bug qui apparaît « parfois » n’est pas magique : il dépend d’une condition que tu ne
contrôles pas encore. Les suspects habituels :

- le **temps** : l’ordre d’arrivée de réponses asynchrones, un délai réseau, l’heure ou la
  date (un test qui échoue le 1er janvier) ;
- les **données** : seulement certains produits, certains noms, certaines longueurs ;
- l’**état** : le bug n’apparaît qu’après une certaine suite d’actions ;
- l’**environnement** : navigateur, fuseau horaire, cache.

La méthode : trouver la condition, puis la **forcer** pour rendre le bug déterministe.
Exemple classique, une recherche qui interroge le serveur à chaque frappe :

```js
// race.js
const books = ['Le Petit Prince', 'Pierre et Jean', 'La Peste', 'Le Parfum'];

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Simule le serveur : une recherche courte renvoie plus de livres, elle est plus lente.
async function searchBooks(query) {
  await wait(query.length === 1 ? 300 : 100);
  return books.filter((title) => title.toLowerCase().includes(query.toLowerCase()));
}

async function onInput(query) {
  console.log(`saisie : « ${query} »`);
  const results = await searchBooks(query);
  console.log(`affichage pour « ${query} » : ${results.join(', ')}`);
}

onInput('p');
setTimeout(() => onInput('pe'), 50); // l’utilisateur tape un second caractère 50 ms plus tard
```

```text
saisie : « p »
saisie : « pe »
affichage pour « pe » : Le Petit Prince, La Peste
affichage pour « p » : Le Petit Prince, Pierre et Jean, La Peste, Le Parfum
```

L’utilisateur a tapé « pe », mais l’écran affiche les résultats de « p » : la réponse la plus
lente est arrivée **en dernier** et a écrasé la bonne. Dans la vraie application, ce bug
n’apparaît que si l’on tape vite et que le serveur répond inégalement : « parfois ». Ici, les
délais fixes le rendent **systématique**. C’est le but : un bug reproduit à coup sûr se
corrige et se vérifie.

Une correction simple : numéroter les requêtes et ignorer toute réponse qui n’est pas celle
de la **dernière** requête.

```js norun
// race-fixed.js (seule la fonction onInput change)
let lastRequestId = 0;

async function onInput(query) {
  const requestId = ++lastRequestId;
  console.log(`saisie : « ${query} » (requête ${requestId})`);
  const results = await searchBooks(query);
  if (requestId !== lastRequestId) {
    console.log(`réponse périmée ignorée : « ${query} »`);
    return;
  }
  console.log(`affichage pour « ${query} » : ${results.join(', ')}`);
}
```

```text
saisie : « p » (requête 1)
saisie : « pe » (requête 2)
affichage pour « pe » : Le Petit Prince, La Peste
réponse périmée ignorée : « p »
```

Dans une vraie application, le moyen le plus sûr de forcer ce genre de condition est
d’ajouter **temporairement un délai côté serveur** à la requête qui doit arriver en dernier.
Ralentir le réseau dans les outils de développement (leçon suivante) rend toutes les
réponses plus lentes, mais pas forcément dans un autre ordre.

## L’IA comme canard en caoutchouc

Une technique connue : expliquer son problème, ligne par ligne, à un canard en caoutchouc. En formulant ce que le code est **censé** faire, on remarque
souvent l’endroit où il fait autre chose. Une IA conversationnelle est un canard qui répond :
elle peut t’aider à reformuler, proposer des hypothèses auxquelles tu n’avais pas pensé,
expliquer un message d’erreur ou une notion.

Elle est en revanche un mauvais **juge** : elle n’a pas exécuté ton code, ne voit pas tes
données, et propose volontiers une correction plausible qui masque le symptôme (un `try`
autour de tout, un `?? 0`). Pour t’en servir sans lui déléguer la compréhension :

- donne-lui ton **cas minimal**, l’attendu, l’obtenu et ce que tu as déjà vérifié ;
- demande des **hypothèses et des expériences**, pas une correction ;
- **vérifie** toi-même chaque hypothèse en exécutant le code ;
- n’accepte une correction que si tu peux expliquer **pourquoi** elle traite la cause ;
- ne colle jamais de secret (clé, mot de passe, fichier `.env`), de données personnelles
  réelles, ni de code que ton organisation interdit de partager.

```text
Voici un cas minimal (Node.js 24) :
  console.log([450, 1200, 380].sort());
Attendu : [ 380, 450, 1200 ]. Obtenu : [ 1200, 380, 450 ].
Avec [450, 380, 990], le résultat est juste.
Ne me donne pas la correction. Propose deux hypothèses qui expliquent les deux résultats,
et pour chacune une expérience d'une ligne qui la confirmerait ou la réfuterait.
```

## Garder une trace : le journal de débogage

Sur un bug qui résiste plus de quelques minutes, tiens un **journal** : un simple fichier
texte ou une note. Il évite de tourner en rond, aide à demander de l’aide (tu sais
exactement ce qui a été essayé) et alimente le message de commit final.

```text
Bug : tri par prix faux dans « boissons »
Reproduction : /catalogue?categorie=boissons, tri croissant → 12,00 € avant 3,80 €
Cas minimal : [450, 1200, 380].sort() → [ 1200, 380, 450 ]

H1 : le tri reçoit des chaînes au lieu de nombres
   → typeof sur chaque prix : 'number' partout. RÉFUTÉE.
H2 : sort() sans fonction de comparaison compare comme du texte
   → [9, 10].sort() donne [ 10, 9 ]. CONFIRMÉE.

Cause : sort() sans comparateur convertit en chaînes (comportement normal).
Correction : sort((a, b) => a - b) dans sortByPrice.
Vérification : test « trie des prix de longueurs différentes » ajouté, échoue avant, passe après.
```

Remarque H1 : une hypothèse réfutée, notée, qui n’aura pas à être revérifiée.

## Pièges courants

- **Corriger avant d’avoir reproduit** : impossible de savoir si la correction marche.
- **Garder tout le contexte** (page entière, base de données) au lieu de réduire : chaque
  essai prend des minutes au lieu de secondes.
- **Changer plusieurs choses à la fois**, puis oublier de retirer les essais inutiles.
- **Se fier à l’affichage** : deux valeurs identiques à l’écran peuvent différer par le type
  ou par des caractères invisibles.
- **Déclarer un bug intermittent « impossible à reproduire »** : cherche la condition (temps,
  données, état, environnement) et force-la.
- **Accepter la correction d’une IA qu’on ne sait pas expliquer.**

## Exercices

### Exercice 1 — Réduire et comparer

Un utilisateur signale que le compteur de mots de son éditeur « se trompe parfois ». Voici la
fonction :

```js
function countWords(text) {
  return text.split(' ').length;
}
```

Trouve au moins trois entrées minimales qui donnent un résultat faux, classe-les par cause,
puis corrige la fonction. Vérifie sur toutes tes entrées et sur la chaîne vide.

:::solution
Essais dans Node.js :

```js norun
console.log(countWords('Le petit prince'));   // 3 : juste
console.log(countWords('Le  petit prince'));  // 4 : deux espaces
console.log(countWords('Le petit\nprince'));  // 2 : retour à la ligne
console.log(countWords(''));                  // 1 : texte vide
console.log(countWords(' Le petit prince ')); // 5 : espaces au début et à la fin
```

Trois causes : `split(' ')` crée un élément vide entre deux espaces consécutives et aux
extrémités ; il ne coupe pas sur les autres blancs (retour à la ligne, tabulation) ; et
`''.split(' ')` donne `['']`, un tableau d’un élément. Correction :

```js
function countWords(text) {
  const trimmed = text.trim();
  if (trimmed === '') return 0;
  return trimmed.split(/\s+/).length;
}
```

`trim()` retire les blancs aux extrémités, `/\s+/` coupe sur toute suite de blancs (espaces,
tabulations, retours à la ligne, espaces insécables). Résultats : 3, 3, 3, 0, 3, et 0 pour
`'\t '`. La comparaison entre `'Le petit prince'` (juste) et chaque variante fausse a
désigné chaque cause.
:::

### Exercice 2 — Des hypothèses vérifiables

Signalement : « Depuis la mise à jour d’hier, certains clients ne reçoivent plus le courriel
de confirmation de commande. » Écris trois hypothèses au format « Si… alors… », chacune avec
l’expérience qui la teste, et classe-les de la plus facile à vérifier à la plus coûteuse.

:::solution
Exemples (d’autres sont valables s’ils sont vérifiables) :

1. « Si le courriel part mais arrive en indésirables, alors le journal d’envoi du serveur
   contient bien ces commandes. » Expérience : chercher dans les journaux l’envoi pour une
   commande signalée. Très rapide.
2. « Si la mise à jour a cassé la validation des adresses, alors les clients concernés ont un
   point commun dans leur adresse (un `+`, une majuscule, un domaine). » Expérience : comparer
   les adresses des clients touchés et non touchés, puis tester la fonction de validation
   avec une adresse de chaque groupe. Rapide.
3. « Si un changement de la mise à jour est en cause, alors la version d’avant-hier envoie le
   courriel pour la même commande. » Expérience : `git diff` entre les deux versions, ou
   `git bisect` sur les commits d’hier avec un test qui reproduit l’envoi. Plus coûteuse.

« Certains clients » appelle une comparaison : qu’ont en commun ceux qui ne reçoivent rien ?
Et « depuis la mise à jour » désigne une fenêtre de temps à exploiter.
:::

### Exercice 3 — Le compteur de visites capricieux

Exécute ce programme plusieurs fois. Explique pourquoi le résultat varie, rends le bug
**systématique** en ne changeant que les délais, puis corrige-le.

```js
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let stored = 0; // simule une valeur enregistrée dans un fichier ou une base

async function readCount() {
  await wait(Math.random() * 20);
  return stored;
}

async function writeCount(value) {
  await wait(Math.random() * 20);
  stored = value;
}

async function addVisit() {
  const count = await readCount();
  await writeCount(count + 1);
}

await Promise.all([addVisit(), addVisit(), addVisit()]);
console.log(`Visites : ${stored}`);
```

:::solution
Sur deux cents exécutions, on a obtenu le plus souvent `Visites : 1` ou `Visites : 2`, et
seulement quelques fois le 3 attendu. Les trois `addVisit` s’exécutent en parallèle : chacune **lit** la valeur, puis **écrit**
`valeur + 1`. Si deux lectures ont lieu avant la première écriture, elles lisent la même
valeur et l’une des visites est perdue. Le résultat dépend de l’ordre, tiré au hasard par les
délais.

Pour le rendre systématique, on remplace `Math.random() * 20` par `10` dans les deux
fonctions : les trois lectures ont alors lieu avant toute écriture, et le programme affiche
`Visites : 1` à chaque fois. C’est le cas minimal reproductible.

Correction : ne pas lancer les visites en parallèle quand elles modifient la même valeur.

```js
for (let i = 0; i < 3; i++) {
  await addVisit(); // une visite après l’autre
}
```

Le programme affiche alors `Visites : 3` à chaque exécution. Avec une vraie base de données,
on demanderait plutôt à la base de faire l’incrément elle-même en une seule opération, ce qui
évite de lire puis d’écrire.
:::

## Récapitulatif

- Reproduire d’abord : des étapes précises, l’attendu, l’obtenu, la fréquence,
  l’environnement. Sans reproduction, pas de preuve de correction.
- Réduire à un cas minimal exécutable seul, puis comparer ce qui marche et ce qui ne marche
  pas : le bug est dans la différence.
- Rendre l’invisible visible avec `typeof`, `JSON.stringify` et les codes des caractères.
- Bissection : observer l’état au milieu, puis dans la moitié fautive ; ou mettre en
  commentaire la moitié du code.
- Une hypothèse se formule « Si X, alors Y donne Z » ; on la teste avec un seul changement à
  la fois, et on annule l’expérience avant la suivante.
- Un bug intermittent dépend d’une condition (temps, données, état, environnement) : la
  forcer le rend systématique.
- L’IA aide à formuler et à trouver des pistes ; c’est toi qui vérifies et qui comprends.
- Un journal de débogage garde les hypothèses confirmées et réfutées.
