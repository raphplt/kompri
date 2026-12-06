---
title: Des tests fiables
summary: Reconnaître un test instable, en trouver la cause (attente fixe, ordre des tests, état partagé, date, fuseau horaire, hasard, sélecteurs CSS, instantanés) et la supprimer au lieu de relancer, puis verrouiller la configuration pour que ces erreurs échouent tout de suite.
durationMinutes: 75
sources:
  - title: Vitest — Configuration (restoreMocks, unstubGlobals)
    url: https://vitest.dev/config/
  - title: Vitest — Snapshot
    url: https://vitest.dev/guide/snapshot.html
  - title: Vitest — Command Line Interface
    url: https://vitest.dev/guide/cli
  - title: MDN — Intl.DateTimeFormat
    url: https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat
---

Un test **instable** (*flaky* en anglais) passe ou échoue sans que le code ait changé : vert
sur ta machine, rouge sur l’intégration continue, vert à la relance. Le coût n’est pas
seulement le temps perdu. Après trois fausses alertes, l’équipe ne lit plus les échecs, et le
jour où un test signale un vrai bug, quelqu’un clique sur « relancer ». Une suite instable
protège moins qu’une suite plus petite mais fiable.

Un test instable a toujours une cause : quelque chose dont le résultat dépend et que le test
ne contrôle pas. Cette leçon passe en revue les causes que tu rencontreras le plus souvent
dans une interface, les reproduit sur l’application « Ateliers du quartier », et termine par
une configuration qui en rend la plupart impossibles.

## Les causes, d’un coup d’œil

| Ce que le test ne contrôle pas | Symptôme typique | Remède |
| --- | --- | --- |
| La durée d’une opération | échoue sur une machine lente | attendre une **condition** (`findBy`), jamais une durée |
| L’ordre des tests | passe seul, échoue dans la suite | chaque test prépare et nettoie son état |
| Un état partagé (DOM, données, doublures) | « Found multiple elements », valeurs d’un autre test | `cleanup`, données neuves, doublures restaurées |
| La date du jour | échoue un autre jour | `vi.setSystemTime` ou date en paramètre |
| Le fuseau horaire | échoue sur une autre machine | fuseau explicite dans le code, dates locales dans le test |
| Le hasard | échoue une fois sur dix | tirage injecté ou remplacé |
| La structure du HTML | échoue après une retouche visuelle | requêtes par rôle et par texte |
| Un instantané enregistré sans relecture | ne détecte rien, ou échoue à tout changement | assertions explicites |

Les cinq premières lignes donnent de vrais tests instables. Les trois dernières donnent des
tests **fragiles** : ils échouent de façon reproductible, mais pour une raison qui n’est pas un
bug. Le remède est le même : retirer au test ce qui ne le regarde pas.

## Attendre une durée au lieu d’une condition

Le réflexe « je mets une petite pause, le temps que ça charge » est la première source
d’instabilité. Pour la reproduire de façon déterministe, ce fichier ralentit l’API simulée à
100 ms, comme une machine d’intégration continue chargée :

```jsx
// src/flaky/wait.test.jsx
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw/utils/delay';
import { expect, it } from 'vitest';
import App from '../App.jsx';
import { server } from '../test/server.js';

const slowServer = http.get('/api/workshops', async () => {
  await delay(100); // une machine d'intégration continue chargée
  return HttpResponse.json([{ id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 }]);
});

it('attente fixe', async () => {
  server.use(slowServer);
  render(<App />);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.getByRole('heading', { name: 'Ateliers à venir' })).toBeInTheDocument();
});

it('attente d’une condition', async () => {
  server.use(slowServer);
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Ateliers à venir' })).toBeInTheDocument();
});
```

```bash
npx vitest run src/flaky/wait.test.jsx
```

```text
 ❯ src/flaky/wait.test.jsx (2 tests | 1 failed) 315ms
   × attente fixe 162ms
   ✓ attente d’une condition 145ms

 FAIL  src/flaky/wait.test.jsx > attente fixe
TestingLibraryElementError: Unable to find an accessible element with the role "heading" and name "Ateliers à venir"
…
      <p
        role="status"
      >
        Chargement des ateliers…
      </p>
```

Le DOM affiché le dit clairement : au bout de 50 ms, la page charge encore. Sur ton
ordinateur, sans le `delay`, la réponse arrive en quelques millisecondes et ce test passe. Il
est donc **vert en local et rouge en intégration continue**, le pire cas.

Augmenter la pause à 500 ms ne règle rien : le test devient lent sur toutes les machines et
échoue toujours sur une machine assez chargée. `findByRole` interroge le DOM jusqu’à ce que
la condition soit vraie (1 000 ms au plus par défaut) : il rend la main dès que possible et
tolère une machine lente.

Avec une durée de réponse irrégulière (entre 0 et 100 ms), le même test à pause fixe passe
une fois sur deux, et il produit souvent l’avertissement de la leçon 2, `An update to App
inside a test was not wrapped in act(...)` : la réponse arrive pendant la pause, en dehors de
tout outil de Testing Library. Cet avertissement est souvent le premier indice d’une attente
mal faite.

:::warning[Et si la condition met vraiment plus d’une seconde ?]
Dans un test d’interface, l’API est simulée : c’est toi qui décides de sa durée. Si un test a
besoin d’un état « lent », simule-le avec `delay` ou une promesse en suspens (leçon 3), et
attends l’état intermédiaire avec `findBy`. L’option `findByRole(…, {}, { timeout: 3000 })`
existe, mais l’allonger pour faire passer un test cache presque toujours un autre problème.
:::

## L’ordre des tests et l’état partagé

Vitest exécute les tests d’un fichier dans l’ordre où ils sont écrits. Un test peut donc
« profiter » sans le savoir de ce qu’un test précédent a laissé, ou en souffrir. Trois
choses se partagent entre les tests d’un même fichier : le DOM, les données du faux serveur et
les doublures.

### Le DOM : `cleanup`

Tu as vu dans la compétence « React : données et formulaires » pourquoi le fichier de
préparation appelle `cleanup()` après chaque test. Revois l’effet de son absence sous l’angle
de l’ordre des tests : retire cette ligne et lance ces deux tests.

```jsx
// src/flaky/cleanup.test.jsx
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import WorkshopList from '../components/WorkshopList.jsx';

const bike = { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 };

it('affiche un atelier', () => {
  render(<WorkshopList workshops={[bike]} />);
  expect(screen.getByRole('listitem')).toHaveTextContent('3 place(s) restante(s)');
});

it('affiche « Complet » sans place', () => {
  render(<WorkshopList workshops={[{ ...bike, seatsLeft: 0 }]} />);
  expect(screen.getByRole('listitem')).toHaveTextContent('Complet');
});
```

```text
   ✓ affiche un atelier 60ms
   × affiche « Complet » sans place 11ms

 FAIL  src/flaky/cleanup.test.jsx > affiche « Complet » sans place
TestingLibraryElementError: Found multiple elements with the role "listitem"
```

Le premier rendu est resté dans le `document.body` : le second test trouve deux éléments de
liste. Testing Library enregistre ce nettoyage tout seul quand le lanceur expose des fonctions
globales `afterEach` ; avec Vitest sans l’option `globals`, c’est à toi de l’appeler. Remets
la ligne : les deux tests passent.

### Les données du faux serveur

Jusqu’ici, le handler `POST /api/registrations` calculait une réponse sans rien mémoriser.
Rends-le plus réaliste : comme la vraie API, il retire une place à l’atelier choisi.

```js
// src/test/server.js — extrait : le faux serveur mémorise l'inscription
export const workshops = [
  { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 },
  { id: 2, title: 'Cuisine anti-gaspillage', date: '2027-01-23', seatsLeft: 0 },
];

export const handlers = [
  http.get('/api/workshops', () => HttpResponse.json(workshops)),
  http.post('/api/registrations', async ({ request }) => {
    const { workshopId } = await request.json();
    const workshop = workshops.find((w) => w.id === workshopId);
    workshop.seatsLeft -= 1; // le faux serveur mémorise l'inscription
    return HttpResponse.json(
      { id: 1, workshopId, seatsLeft: workshop.seatsLeft },
      { status: 201 },
    );
  }),
];
```

Puis écris deux tests qui, chacun, sont corrects :

```jsx
// src/flaky/order.test.jsx
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import App from '../App.jsx';

it('inscrit Awa à l’atelier vélo', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByRole('textbox', { name: 'Nom' }), 'Awa Diallo');
  await user.type(screen.getByRole('textbox', { name: 'Adresse électronique' }), 'awa@example.fr');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Atelier' }), 'Réparer son vélo');
  await user.click(screen.getByRole('button', { name: 'M’inscrire' }));

  expect(await screen.findByText('Inscription enregistrée pour « Réparer son vélo ».')).toBeInTheDocument();
});

it('affiche les places restantes', async () => {
  render(<App />);
  const bike = (await screen.findByRole('heading', { name: 'Réparer son vélo' })).closest('li');
  expect(within(bike).getByText('3 place(s) restante(s)')).toBeInTheDocument();
});
```

```text
   ✓ inscrit Awa à l’atelier vélo 260ms
   × affiche les places restantes 17ms

 FAIL  src/flaky/order.test.jsx > affiche les places restantes
TestingLibraryElementError: Unable to find an element with the text: 3 place(s) restante(s). …
<li>
  <h3>
    Réparer son vélo
  </h3>
  <p>
    16 janvier 2027
  </p>
  <p>
    2 place(s) restante(s)
  </p>
</li>
```

Le tableau `workshops` est un objet du module, partagé par tous les tests du fichier :
l’inscription du premier test a laissé « 2 places ». Deux réflexes pour confirmer une
dépendance d’ordre :

```bash
# Lancer un seul test (filtre sur le nom) : il passe
npx vitest run src/flaky/order.test.jsx -t "affiche les places"

# Mélanger l'ordre, avec une graine pour pouvoir rejouer le même ordre
npx vitest run src/flaky/order.test.jsx --sequence.shuffle --sequence.seed=3
```

```text
 ✓ src/flaky/order.test.jsx (2 tests | 1 skipped) 144ms

 Test Files  1 passed (1)
      Tests  1 passed | 1 skipped (2)
```

Le test passe seul. Avec `--sequence.shuffle`, la graine 3 place « affiche les places » en
premier et tout passe ; les graines 1 et 2 gardent l’ordre d’origine et le test échoue. Un
test qui passe ou non selon la graine dépend de l’ordre. La graine sert à rejouer exactement
l’ordre qui a échoué pendant que tu cherches la cause.

Le remède n’est pas de réordonner les tests, mais de repartir de **données neuves** à chaque
test :

```js
// src/test/server.js — version finale
import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';

const initialWorkshops = [
  { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 },
  { id: 2, title: 'Cuisine anti-gaspillage', date: '2027-01-23', seatsLeft: 0 },
];

// Données du faux serveur : une copie neuve pour chaque test.
let workshops = structuredClone(initialWorkshops);

export function resetWorkshops() {
  workshops = structuredClone(initialWorkshops);
}

export const handlers = [
  http.get('/api/workshops', () => HttpResponse.json(workshops)),
  http.post('/api/registrations', async ({ request }) => {
    const { workshopId } = await request.json();
    const workshop = workshops.find((w) => w.id === workshopId);
    workshop.seatsLeft -= 1; // le faux serveur mémorise l'inscription
    return HttpResponse.json(
      { id: 1, workshopId, seatsLeft: workshop.seatsLeft },
      { status: 201 },
    );
  }),
];

export const server = setupServer(...handlers);
```

`structuredClone` copie le tableau **et** les objets qu’il contient ; un simple
`[...initialWorkshops]` copierait le tableau mais partagerait les objets, et
`workshop.seatsLeft -= 1` modifierait encore les données de départ. Le fichier de préparation
appelle `resetWorkshops()` après chaque test (configuration finale plus bas). Les handlers
lisent la variable `workshops` au moment de chaque requête : ils voient la nouvelle copie.

### Les doublures non restaurées

Depuis la leçon 1, tu sais que `vi.stubGlobal` doit être annulé. C’est vrai de toute doublure
qui **remplace** quelque chose. Un cas très courant : rendre `console.error` silencieux
pendant un test qui provoque volontairement une erreur.

```js
// src/flaky/spy.test.js
import { expect, it, vi } from 'vitest';

it('rend console.error silencieux pour une erreur attendue', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  console.error('erreur attendue, masquée');
  expect(console.error).toHaveBeenCalledTimes(1);
});

it('affiche les erreurs inattendues', () => {
  console.error('ce message devrait apparaître');
  expect(vi.isMockFunction(console.error)).toBe(false);
});
```

```text
   ✓ rend console.error silencieux pour une erreur attendue 3ms
   × affiche les erreurs inattendues 5ms

AssertionError: expected true to be false // Object.is equality
```

Le second test a hérité du `console.error` muet : le message n’apparaît nulle part. Dans une
vraie suite, ce serait pire qu’un échec : les avertissements `act(...)` et les erreurs de
React de tous les tests suivants du fichier disparaîtraient en silence.

Vitest 5 distingue trois niveaux de remise à zéro des doublures, plus une option pour
`vi.stubGlobal` :

| Option de configuration | Effet entre les tests | Par défaut |
| --- | --- | --- |
| `clearMocks` | efface l’historique des appels (`mock.calls`) | activée |
| `mockReset` | efface l’historique et l’implémentation donnée par `mockReturnValue`, `mockImplementation`… | désactivée |
| `restoreMocks` | remet en place l’original remplacé par `vi.spyOn` | désactivée |
| `unstubGlobals` | annule les `vi.stubGlobal` | désactivée |

Comme `clearMocks` est active, un `vi.fn()` défini en haut du fichier repart à zéro appel dans
chaque test ; mais l’original remplacé par `vi.spyOn` n’est **pas** remis en place. Active
`restoreMocks` et `unstubGlobals` dans `vite.config.js` (plus bas) : le second test passe et
affiche bien son message.

```text
stderr | src/flaky/spy.test.js > affiche les erreurs inattendues
ce message devrait apparaître

 ✓ src/flaky/spy.test.js > rend console.error silencieux pour une erreur attendue 3ms
 ✓ src/flaky/spy.test.js > affiche les erreurs inattendues 1ms
```

## Le temps, le fuseau horaire et le hasard

### La date du jour

Imagine une fonction qui affiche « dans 3 jours », « demain » ou « aujourd’hui » :

```js
// src/lib/countdown.js — « dans 3 jours », « demain », « aujourd’hui »
const DAY = 24 * 60 * 60 * 1000;

export function countdown(dateString, now = new Date()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.round((Date.parse(dateString) - today) / DAY);
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  return `dans ${days} jours`;
}
```

Imagine un test écrit le 6 décembre 2026 : `expect(countdown('2027-01-16')).toBe('dans 41
jours')`. Ce jour-là, il passe. Dès le lendemain, il échoue, sans que le code ait changé. Pas
besoin d’attendre pour le constater : ce fichier rejoue ce test **le 7 décembre 2026**, en
figeant l’horloge avec les outils de la leçon 3. Son résultat est le même quel que soit le
jour où tu le lances.

```js
// src/lib/countdown.flaky.test.js — le test du 6 décembre, rejoué le lendemain
import { expect, it, vi } from 'vitest';
import { countdown } from './countdown.js';

it('compte les jours jusqu’à l’atelier', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-07T10:00:00Z')); // le lendemain de l’écriture du test
  expect(countdown('2027-01-16')).toBe('dans 41 jours'); // valeur juste… la veille
});
```

```text
AssertionError: expected 'dans 40 jours' to be 'dans 41 jours' // Object.is equality

Expected: "dans 41 jours"
Received: "dans 40 jours"
```

Supprime ce fichier après l’essai : il échoue exprès. Deux façons de contrôler la date, la
première vue en leçon 3 :

```js
// src/lib/countdown.test.js
import { expect, it, vi } from 'vitest';
import { countdown } from './countdown.js';

it('fige la date avec vi.setSystemTime', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-13T09:30:00Z'));
  expect(countdown('2027-01-16')).toBe('dans 3 jours');
  expect(countdown('2027-01-14')).toBe('demain');
});

it('ou reçoit la date du jour en paramètre', () => {
  expect(countdown('2027-01-16', new Date('2027-01-16T22:00:00Z'))).toBe('aujourd’hui');
});
```

Le paramètre `now = new Date()` est la solution la plus simple : le code de production
n’envoie rien, le test envoie la date qu’il veut. `vi.setSystemTime` sert quand la date est
lue loin du test, par exemple dans un composant. N’oublie pas `vi.useRealTimers()` après le
test ; le fichier de préparation le fait déjà.

### Le fuseau horaire

Une date « 2027-01-16 » sans heure est lue par JavaScript comme **minuit UTC**. L’afficher
dans le fuseau de la machine peut donc changer de jour. Exécute ce bloc :

```js
const date = new Date('2027-01-16'); // minuit UTC

for (const timeZone of ['Europe/Paris', 'UTC', 'America/Montreal']) {
  const format = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone });
  console.log(timeZone.padEnd(17), format.format(date));
}

console.log(date.toISOString());
```

```text
Europe/Paris      16 janvier 2027
UTC               16 janvier 2027
America/Montreal  15 janvier 2027
2027-01-16T00:00:00.000Z
```

À Montréal, minuit UTC tombe la veille au soir. C’est pourquoi `WorkshopList` crée son
format avec `timeZone: 'UTC'` : la date d’un atelier est un jour du calendrier, pas un
instant. Sans cette option, le test de la leçon 1 passe à Paris… et échoue sur une machine
réglée sur un autre fuseau. Sous Linux et macOS, la variable d’environnement `TZ` change le
fuseau d’une commande ; c’est un bon contrôle à lancer de temps en temps :

```bash
TZ=America/Montreal npx vitest run src/components/WorkshopList.test.jsx
```

Avec `{ dateStyle: 'long' }` seul dans `WorkshopList`, cette commande donne :

```text
 FAIL  src/components/WorkshopList.test.jsx > affiche chaque atelier avec sa date et ses places
TestingLibraryElementError: Unable to find an element with the text: 16 janvier 2027. …
        <p>
          15 janvier 2027
```

Ici, le test a trouvé un **vrai bug** : un utilisateur à Montréal verrait la mauvaise date.
Le remède est dans le code (fuseau explicite), pas dans le test. Les serveurs d’intégration
continue tournent souvent en UTC et les postes de développement à l’heure locale : un test
qui ne passe que dans l’un des deux fuseaux est un test instable qui attend son heure.

### Le hasard

Un conseil tiré au hasard sous le formulaire, une animation à durée aléatoire, un identifiant
généré : tout ce qui lit `Math.random()` ou `crypto.randomUUID()` donne un résultat différent
à chaque exécution. Même remède que pour la date : injecter la source, ou la remplacer.

```js
// src/lib/tips.js — un conseil au hasard sous le formulaire
export const tips = [
  'Arrive cinq minutes en avance.',
  'Apporte une gourde.',
  'Préviens si tu ne peux plus venir.',
];

export function pickTip(random = Math.random) {
  return tips[Math.floor(random() * tips.length)];
}
```

```js
// src/lib/tips.test.js
import { expect, it, vi } from 'vitest';
import { pickTip, tips } from './tips.js';

it('renvoie un des conseils', () => {
  expect(tips).toContain(pickTip());
});

it('choisit le dernier conseil pour un tirage proche de 1', () => {
  expect(pickTip(() => 0.99)).toBe('Préviens si tu ne peux plus venir.');
});

it('fonctionne aussi en remplaçant Math.random', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  expect(pickTip()).toBe('Arrive cinq minutes en avance.');
});
```

```text
 ✓ src/lib/tips.test.js > renvoie un des conseils 4ms
 ✓ src/lib/tips.test.js > choisit le dernier conseil pour un tirage proche de 1 1ms
 ✓ src/lib/tips.test.js > fonctionne aussi en remplaçant Math.random 1ms
```

Le premier test accepte n’importe quel résultat valide : il est stable. Les deux suivants
fixent le tirage pour vérifier un cas précis (les bornes sont les cas intéressants). Grâce à
`restoreMocks`, le `Math.random` remplacé ne fuit pas dans les autres tests.

## Les sélecteurs CSS : fragiles plutôt qu’instables

Un test qui va chercher un élément par sa position dans le HTML dépend de la structure, pas
de ce que voit l’utilisateur :

```jsx
// src/flaky/css.test.jsx
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import WorkshopList from '../components/WorkshopList.jsx';

const bike = { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 };

it('sélecteur CSS', () => {
  const { container } = render(<WorkshopList workshops={[bike]} />);
  expect(container.querySelector('li > p:nth-child(3)')).toHaveTextContent('3 place(s) restante(s)');
});

it('requête par texte', () => {
  render(<WorkshopList workshops={[bike]} />);
  expect(screen.getByText('3 place(s) restante(s)')).toBeInTheDocument();
});
```

Les deux passent. Ajoute maintenant un badge `<p className="badge">Atelier gratuit</p>` sous
le titre de chaque atelier, une retouche purement visuelle :

```text
   × sélecteur CSS 25ms
   ✓ requête par texte 7ms

 FAIL  src/flaky/css.test.jsx > sélecteur CSS
Error: expect(element).toHaveTextContent()

Expected element to have text content:
  3 place(s) restante(s)
Received:
  16 janvier 2027
```

Aucun bug, mais un test rouge : le troisième paragraphe est maintenant la date. Les classes
CSS posent le même problème (elles changent avec le design) et ne disent rien de
l’accessibilité. Les requêtes de la leçon 2, par rôle, nom accessible et texte, survivent aux
retouches et échouent quand l’utilisateur ne peut plus trouver l’information.

## Les instantanés (*snapshots*)

`expect(valeur).toMatchSnapshot()` enregistre la valeur dans un fichier
`__snapshots__/*.snap` au **premier** passage, puis compare les passages suivants à cet
enregistrement. C’est tentant : une ligne, et « tout » le rendu est vérifié.

```jsx
// src/App.snapshot.test.jsx
import { render, screen, waitForElementToBeRemoved } from '@testing-library/react';
import { expect, it } from 'vitest';
import App from './App.jsx';

it('correspond à l’instantané', async () => {
  const { container } = render(<App />);
  await waitForElementToBeRemoved(() => screen.queryByText('Chargement des ateliers…'));
  expect(container).toMatchSnapshot();
});
```

Suppose que, le jour où ce test est écrit, l’application a un bug et que l’API répond 500
(pour le reproduire, ajoute un `server.use` qui renvoie
`HttpResponse.json({ error: 'Panne simulée' }, { status: 500 })`). Premier passage :

```text
 ✓ src/App.snapshot.test.jsx (1 test) 92ms

  Snapshots  1 written
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

Vert. Le fichier enregistré contient pourtant ceci :

```text
    <div>
      <p>
        Erreur : 
        Panne simulée
      </p>
      <button
        type="button"
      >
        Réessayer
      </button>
    </div>
```

Un instantané ne vérifie pas que le rendu est **correct**, seulement qu’il n’a **pas changé**.
Il a validé une page d’erreur. Quand le bug est corrigé, le test échoue avec un différentiel
d’une centaine de lignes (`Snapshot … mismatched`) ; la réaction habituelle est
`npx vitest run -u`, qui réenregistre tout sans relecture. Le test ne sert alors plus à rien
dans aucun des deux sens.

Deux détails utiles :

- en intégration continue (variable `CI` définie), Vitest n’écrit pas d’instantané manquant :
  le test échoue avec `Snapshot … mismatched` au lieu de passer silencieusement ;
- le fichier `.snap` se commite et se relit dans la revue de code comme du code.

Préfère des assertions explicites sur ce qui compte (exercice 3). Un instantané reste
acceptable pour une petite valeur stable et lisible, relue à la création : un objet de
configuration, un message formaté.

## Interdire les requêtes imprévues

En leçon 3, un test attendait un message d’erreur et passait… parce qu’une requête sans
handler faisait échouer `fetch`. `onUnhandledFrame: 'error'` affiche l’erreur dans la
console, mais ne fait pas échouer le test. MSW émet un événement `request:unhandled` pour
chaque requête sans handler ; le fichier de préparation peut les noter et faire échouer le
test qui les a émises. Pour le voir, introduis une faute de frappe dans l’URL de `App.jsx`
(`/api/workshop` au lieu de `/api/workshops`) et lance ce test :

```jsx
// src/flaky/unhandled.test.jsx
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { expect, it } from 'vitest';
import App from '../App.jsx';
import { server } from '../test/server.js';

it('affiche une erreur quand le serveur est en panne', async () => {
  server.use(
    http.get('/api/workshops', () => HttpResponse.json({ error: 'Panne' }, { status: 500 })),
  );
  render(<App />);
  expect(await screen.findByText(/^Erreur/)).toBeInTheDocument();
});
```

Avec la configuration finale ci-dessous :

```text
stderr | src/flaky/unhandled.test.jsx > affiche une erreur quand le serveur est en panne
[MSW] Error: intercepted a request without a matching request handler:

  • GET /api/workshop

If you still wish to intercept this unhandled request, please create a request handler for it.
Read more: https://mswjs.io/docs/http/intercepting-requests

 FAIL  src/flaky/unhandled.test.jsx > affiche une erreur quand le serveur est en panne
AssertionError: requêtes sans handler: expected [ 'GET /api/workshop' ] to deeply equal []

- Expected
+ Received

- []
+ [
+   "GET /api/workshop",
+ ]

 ❯ src/test/setup.js:24:64
```

Sans cette vérification, le test passait : l’application affichait bien « Erreur : … », mais
celle d’un serveur injoignable, pas celle du 500 simulé. L’expression régulière `/^Erreur/`,
trop permissive, y contribuait aussi ; `'Erreur : Panne'` aurait échoué.

## Relancer n’est pas réparer

Vitest sait relancer un test en échec : `--retry=3`, ou l’option `retry` dans la
configuration. Prends un test à pause fixe face à un serveur dont la durée de réponse varie
entre 0 et 100 ms :

```jsx
// src/flaky/random.test.jsx
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw/utils/delay';
import { expect, it } from 'vitest';
import App from '../App.jsx';
import { server } from '../test/server.js';

it('attente fixe, serveur irrégulier', async () => {
  server.use(
    http.get('/api/workshops', async () => {
      await delay(Math.random() * 100); // entre 0 et 100 ms
      return HttpResponse.json([]);
    }),
  );
  render(<App />);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.getByRole('heading', { name: 'Ateliers à venir' })).toBeInTheDocument();
});
```

Avec le rapporteur par défaut, `npx vitest run src/flaky/random.test.jsx --retry=3` affiche
souvent seulement :

```text
 ✓ src/flaky/random.test.jsx (1 test) 215ms
```

Ce rapporteur ne détaille un test que s’il dépasse 300 ms (seuil `slowTestThreshold`) : la
mention des relances n’apparaît alors que par hasard. Il faut `--reporter=verbose` pour la voir
à chaque fois :

```text
 ✓ src/flaky/random.test.jsx > attente fixe, serveur irrégulier 296ms (retry x2)
      Tests  1 passed (1)
```

Le résumé dit « 1 passed » ; seul le détail `(retry x2)` trahit les deux échecs. La relance
transforme un signal utile (« ce test est instable ») en bruit invisible. À l’inverse,
`--repeats` lance chaque test plusieurs fois et **montre** l’instabilité. Une exécution
possible (le nombre d’échecs varie d’un lancement à l’autre, c’est tout le problème) :

```bash
npx vitest run src/flaky/random.test.jsx --repeats=9
```

```text
   × attente fixe, serveur irrégulier 677ms (repeat x9)
 FAIL  src/flaky/random.test.jsx > attente fixe, serveur irrégulier (1st repeat, 2nd repeat, 3rd repeat, 4th repeat, 6th repeat, 8th repeat)
      Tests  1 failed (1)
```

Bonne pratique : quand tu soupçonnes un test, lance-le avec `--repeats` et avec
`--sequence.shuffle` ; quand tu as trouvé la cause, corrige-la. Si une équipe active des
relances en intégration continue, elle doit au moins lire les tests marqués « retry » et les
traiter comme des bugs.

## La configuration finale

```js
// vite.config.js
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    restoreMocks: true, // remet en place ce que vi.spyOn a remplacé
    unstubGlobals: true, // annule les vi.stubGlobal
  },
});
```

```js
// src/test/setup.js — version finale
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, vi } from 'vitest';
import { resetWorkshops, server } from './server.js';

// Active les avertissements act(...) de React (voir leçon 2).
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Note chaque requête qu'aucun handler n'a prise en charge.
const unhandledRequests = [];
server.events.on('request:unhandled', ({ request }) => {
  unhandledRequests.push(`${request.method} ${new URL(request.url).pathname}`);
});

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetWorkshops();
  vi.useRealTimers();
  // Fait échouer le test qui a émis une requête imprévue.
  expect(unhandledRequests.splice(0), 'requêtes sans handler').toEqual([]);
});

afterAll(() => server.close());
```

Ce que chaque ligne empêche :

| Ligne | Cause d’instabilité écartée |
| --- | --- |
| `cleanup()` | un rendu qui reste dans le DOM du test suivant |
| `server.resetHandlers()` | une surcharge `server.use` qui s’applique aux tests suivants |
| `resetWorkshops()` | des données du faux serveur modifiées par un test précédent |
| `vi.useRealTimers()` | de faux minuteurs ou une date figée qui débordent |
| `restoreMocks`, `unstubGlobals` | un `vi.spyOn` ou un `vi.stubGlobal` jamais annulé |
| `request:unhandled` + `expect` | un test qui passe grâce à une requête imprévue |

`vi.unstubAllGlobals()` a disparu du fichier : l’option `unstubGlobals` le remplace. Avec
cette configuration, et une fois retirés les deux fichiers qui échouent exprès
(`src/flaky/wait.test.jsx` et `src/flaky/random.test.jsx`), toute la suite passe aussi avec
`--sequence.shuffle`, quelle que soit la graine : c’est un bon contrôle à ajouter de temps en
temps.

## Pièges courants

1. **Allonger une pause ou un délai** pour faire passer un test : la cause reste, le test
   ralentit. Attends une condition.
2. **Un test qui ne passe que dans l’ordre** : vérifie-le avec `-t` et `--sequence.shuffle`,
   puis supprime l’état partagé au lieu de réordonner.
3. **Copier des données de départ avec `[...tableau]`** : les objets restent partagés.
   Utilise `structuredClone`.
4. **`server.use` dans un `beforeAll`** : `resetHandlers` l’efface après le premier test
   (exercice 1). Les surcharges se placent dans le test ou dans un `beforeEach`.
5. **Construire une date de test avec `Z`** pour vérifier une heure **locale** : le résultat
   dépend du fuseau de la machine (exercice 2).
6. **Un `vi.spyOn(console, 'error')` jamais restauré** : les avertissements des tests suivants
   disparaissent. Active `restoreMocks`.
7. **Lancer `-u` pour faire passer un instantané** sans lire le différentiel.
8. **Accepter « ça passe à la relance »** : un test instable est un bug, du test ou du code.

## Exercices

### Exercice 1 — Une panne qui ne dure qu’un test

Ce fichier teste l’affichage d’une panne. Le premier test passe, le second échoue, et passe
quand on le lance seul avec `-t "propose"`. Explique pourquoi, et corrige.

```jsx
// src/App.outage.test.jsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeAll, describe, expect, it } from 'vitest';
import App from './App.jsx';
import { server } from './test/server.js';

describe('quand l’API est en panne', () => {
  beforeAll(() => {
    server.use(
      http.get('/api/workshops', () =>
        HttpResponse.json({ error: 'Maintenance en cours' }, { status: 503 }),
      ),
    );
  });

  it('affiche le message du serveur', async () => {
    render(<App />);
    expect(await screen.findByText('Erreur : Maintenance en cours')).toBeInTheDocument();
  });

  it('propose de réessayer', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Erreur : Maintenance en cours')).toBeInTheDocument();
  });
});
```

```text
     ✓ affiche le message du serveur 74ms
     × propose de réessayer 1009ms

 FAIL  … > quand l’API est en panne > propose de réessayer
TestingLibraryElementError: Unable to find role="button" and name "Réessayer"
```

:::solution
`beforeAll` s’exécute **une fois**, avant le premier test du bloc. Après ce premier test, le
`afterEach` du fichier de préparation appelle `server.resetHandlers()`, qui retire la
surcharge. Le second test reçoit donc la liste normale des ateliers : pas de message
d’erreur, pas de bouton « Réessayer », et `findByRole` abandonne au bout d’une seconde (d’où
les 1009 ms). Lancé seul, le second test est le premier du bloc et profite de la surcharge.

Correction : remplacer `beforeAll` par `beforeEach` (import compris).

```jsx
import { beforeEach, describe, expect, it } from 'vitest';

describe('quand l’API est en panne', () => {
  beforeEach(() => {
    server.use(
      http.get('/api/workshops', () =>
        HttpResponse.json({ error: 'Maintenance en cours' }, { status: 503 }),
      ),
    );
  });
  // … les deux tests inchangés
});
```

```text
 ✓ … > quand l’API est en panne > affiche le message du serveur 81ms
 ✓ … > quand l’API est en panne > propose de réessayer 82ms
```

Le second test vérifie au passage que « Réessayer » relance bien une requête : la surcharge
répond 503 à chaque appel.
:::

### Exercice 2 — Bonjour ou bonsoir ?

```js
// src/lib/greeting.js — « Bonjour » avant 18 h, « Bonsoir » ensuite
export function greeting(now = new Date()) {
  return now.getHours() < 18 ? 'Bonjour' : 'Bonsoir';
}
```

```js
// src/lib/greeting.test.js
import { expect, it } from 'vitest';
import { greeting } from './greeting.js';

it('dit bonjour à 17 h 30', () => {
  expect(greeting(new Date('2027-01-16T17:30:00Z'))).toBe('Bonjour');
});

it('dit bonsoir à 18 h', () => {
  expect(greeting(new Date('2027-01-16T18:00:00Z'))).toBe('Bonsoir');
});
```

Ces tests passent sur le serveur d’intégration continue, réglé en UTC. Que donnent-ils sur un
poste à Paris, puis à Montréal ? Corrige **les tests** (le code est correct : il salue selon
l’heure locale de l’utilisateur), et vérifie avec `TZ`.

:::solution
`getHours()` renvoie l’heure **locale**. Les dates de test, suffixées `Z`, sont des instants
UTC : 17 h 30 UTC font 18 h 30 à Paris et 12 h 30 à Montréal (en janvier).

```text
== Europe/Paris
 × … > dit bonjour à 17 h 30
AssertionError: expected 'Bonsoir' to be 'Bonjour' // Object.is equality

== America/Montreal
 × … > dit bonsoir à 18 h
AssertionError: expected 'Bonjour' to be 'Bonsoir' // Object.is equality
```

Le test doit construire une heure locale, ce que fait le constructeur à plusieurs arguments
(attention, les mois commencent à 0) :

```js
// src/lib/greeting.test.js
import { expect, it } from 'vitest';
import { greeting } from './greeting.js';

// new Date(année, mois - 1, jour, heure, minute) : une heure locale,
// quel que soit le fuseau de la machine.
it('dit bonjour à 17 h 59', () => {
  expect(greeting(new Date(2027, 0, 16, 17, 59))).toBe('Bonjour');
});

it('dit bonsoir à 18 h', () => {
  expect(greeting(new Date(2027, 0, 16, 18, 0))).toBe('Bonsoir');
});
```

```bash
TZ=Europe/Paris npx vitest run src/lib/greeting.test.js
TZ=America/Montreal npx vitest run src/lib/greeting.test.js
```

Les deux tests passent dans tous les fuseaux. On en a profité pour tester la vraie limite :
17 h 59 et 18 h 00. Retiens la règle : une date-calendrier (« le 16 janvier ») se formate avec
un fuseau explicite ; une heure locale se construit en heure locale dans le test.
:::

### Exercice 3 — Remplacer l’instantané

Remplace le test d’instantané de l’accueil (section « Les instantanés ») par un test explicite
qui vérifie, avec les données par défaut du faux serveur : la région « Ateliers à venir »,
deux ateliers, les places du premier, « Complet » pour le second, et l’absence de message
d’erreur. Vérifie ensuite qu’il **échoue** si l’API répond 500.

:::solution
```jsx
// src/App.home.test.jsx — ce que la page d'accueil doit montrer
import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import App from './App.jsx';

it('liste les ateliers à venir avec leurs places', async () => {
  render(<App />);

  const section = await screen.findByRole('region', { name: 'Ateliers à venir' });
  const items = within(section).getAllByRole('listitem');
  expect(items).toHaveLength(2);
  expect(items[0]).toHaveTextContent('Réparer son vélo');
  expect(items[0]).toHaveTextContent('3 place(s) restante(s)');
  expect(items[1]).toHaveTextContent('Complet');
  expect(screen.queryByText(/^Erreur/)).not.toBeInTheDocument();
});
```

`<section aria-labelledby="workshops-title">` a le rôle `region` parce qu’elle a un nom
accessible, celui de son titre. Avec une surcharge 500 ajoutée avant `render`, le test échoue
dès la première ligne :

```text
TestingLibraryElementError: Unable to find role="region" and name "Ateliers à venir"
```

Contrairement à l’instantané, ce test dit **ce qui doit être vrai**. Il ne casse pas si tu
ajoutes un badge ou changes une classe, et il casse si la liste disparaît ou si les places
sont fausses. Le dernier `expect` utilise `queryByText`, qui renvoie `null` au lieu de lever
une erreur : c’est la requête faite pour vérifier une absence.
:::

## Récapitulatif

- Un test instable dépend de quelque chose qu’il ne contrôle pas : durée, ordre, état
  partagé, date, fuseau, hasard. Un test fragile dépend de détails sans rapport avec
  l’utilisateur : structure HTML, classes, instantané.
- Jamais de pause fixe : `findBy` attend une condition ; un état lent se simule avec `delay`.
- Dépendance d’ordre : se confirme avec `-t` (le test seul) et
  `--sequence.shuffle --sequence.seed=N` ; se corrige en repartant d’un état neuf à chaque
  test (`cleanup`, `resetHandlers`, données recopiées avec `structuredClone`).
- `clearMocks` est actif par défaut dans Vitest 5, pas `restoreMocks` ni `unstubGlobals` :
  active-les pour qu’aucun `vi.spyOn` ni `vi.stubGlobal` ne déborde.
- Date : paramètre `now = new Date()` ou `vi.setSystemTime`. Fuseau : `timeZone` explicite
  pour une date-calendrier, `new Date(2027, 0, 16, 18, 0)` pour une heure locale, et un
  contrôle avec `TZ=…`. Hasard : tirage injecté ou `vi.spyOn(Math, 'random')`.
- Un instantané vérifie que rien n’a changé, pas que c’est juste ; préfère des assertions
  explicites, et ne lance jamais `-u` sans relire.
- `server.events.on('request:unhandled', …)` et un `expect` dans `afterEach` font échouer tout
  test qui émet une requête imprévue.
- `--retry` cache l’instabilité, `--repeats` la révèle : corrige la cause.
