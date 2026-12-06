---
title: Simuler le réseau et le temps
summary: Passer d’une doublure de fetch à Mock Service Worker pour simuler l’API au niveau du réseau, tester chargements, erreurs HTTP et pannes de réseau, puis contrôler les minuteurs avec les faux minuteurs de Vitest et user-event.
durationMinutes: 75
sources:
  - title: Mock Service Worker — Node.js integration
    url: https://mswjs.io/docs/integrations/node
  - title: Mock Service Worker — API setupServer
    url: https://mswjs.io/docs/api/setup-server
  - title: Vitest — API vi (faux minuteurs, doublures)
    url: https://vitest.dev/api/vi.html
  - title: Testing Library — user-event, option advanceTimers
    url: https://testing-library.com/docs/user-event/options
---

## Le problème : des doublures qui en savent trop

Jusqu’ici, tu as remplacé le réseau par une doublure de `fetch` :

```jsx
vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(200, workshops)));
```

Vitest propose une variante, `vi.spyOn`, qui **espionne** la vraie fonction et peut remplacer
son résultat ; `vi.restoreAllMocks()` la remet ensuite en place :

```jsx
const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, workshops));
render(<App />);
expect(await screen.findByRole('heading', { name: 'Réparer son vélo' })).toBeInTheDocument();
expect(spy).toHaveBeenCalledWith('/api/workshops', expect.objectContaining({ method: 'GET' }));
```

Les deux fonctionnent (essais faits), mais elles ont trois défauts quand l’application grandit.

1. **Le test dépend de la façon dont le code appelle le réseau.** La doublure répond « dans
   l’ordre des appels » (`mockResolvedValueOnce`), quelle que soit l’adresse. Si demain `App`
   charge aussi `/api/me` avant `/api/workshops`, la première réponse préparée part au mauvais
   endroit. Et si le code passe à une bibliothèque HTTP qui n’utilise pas le `fetch` global,
   toutes les doublures tombent.
2. **Chaque test refabrique des `Response`** à la main, en-têtes compris.
3. **Rien ne signale une requête imprévue.** `vi.fn()` répond `undefined` à n’importe quel
   appel ; le code plante plus loin, avec un message sans rapport.

:::warning[Une doublure de module : `vi.mock`]
Tu croiseras aussi `vi.mock`, qui remplace **tout un module** importé, par exemple un
composant enfant, dans un fichier de test :

```jsx
vi.mock('./components/WorkshopList.jsx', () => ({ default: vi.fn(() => null) }));
```

Vitest remonte cet appel en tête du fichier : `App` reçoit alors une fonction doublure qui
n’affiche rien. Un test peut ensuite vérifier `expect(WorkshopList).toHaveBeenCalled()`, mais
cela prouve seulement que React a appelé la fonction : essai fait, ce test passe même quand
l’API renvoie une liste vide et que la page n’affiche aucun atelier. C’est un détail
d’implémentation (leçon 1). Réserve `vi.mock` aux modules impossibles à exécuter dans un test,
jamais pour éviter d’afficher un enfant.

:::

La solution consiste à simuler le réseau **au niveau des requêtes** : décrire « quand une
requête `GET /api/workshops` arrive, réponds ceci », et laisser le code appeler `fetch`
normalement. C’est ce que fait **Mock Service Worker** (MSW).

## Mock Service Worker en Node.js

MSW intercepte les requêtes émises par le programme et les confie à des **handlers**
(gestionnaires) que tu écris. Dans le navigateur, il s’appuie sur un *service worker* ; dans
Node.js, donc dans Vitest, il remplace les modules de requêtes (`fetch` compris) par des
versions qui consultent tes handlers. Ton composant ne sait rien de tout cela.

```bash
npm install --save-dev msw
```

Les exemples utilisent MSW 3.0. La version 3 a changé deux choses que tu croiseras dans des
tutoriels et des réponses d’IA plus anciens :

| MSW 2 | MSW 3 (documentation actuelle) |
| --- | --- |
| `import { http, HttpResponse, delay } from 'msw'` | `import { http, HttpResponse } from 'msw/http'` et `import { delay } from 'msw/utils/delay'` |
| `server.listen({ onUnhandledRequest: 'error' })` | `server.listen({ onUnhandledFrame: 'error' })` |

L’ancien import fonctionne encore dans la version installée pour cette leçon, mais suis la
documentation. L’ancien **nom d’option**, lui, est un piège : il est ignoré sans erreur. Tu
verras plus bas ce que cela coûte.

### Les handlers partagés

```js
// src/test/server.js — le faux serveur partagé par tous les tests
import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';

export const workshops = [
  { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 },
  { id: 2, title: 'Cuisine anti-gaspillage', date: '2027-01-23', seatsLeft: 0 },
];

export const handlers = [
  http.get('/api/workshops', () => HttpResponse.json(workshops)),
  http.post('/api/registrations', async ({ request }) => {
    const { workshopId } = await request.json();
    const workshop = workshops.find((w) => w.id === workshopId);
    return HttpResponse.json(
      { id: 1, workshopId, seatsLeft: workshop.seatsLeft - 1 },
      { status: 201 },
    );
  }),
];

export const server = setupServer(...handlers);
```

- `http.get(chemin, résolveur)` déclare un handler. Le chemin peut être relatif : dans jsdom,
  la page a une adresse (`http://localhost:3000/` par défaut dans Vitest), et `/api/workshops`
  est résolu par rapport à elle, exactement comme dans le navigateur.
- Le **résolveur** reçoit un objet dont `request` est une vraie `Request` : `await
  request.json()` lit le corps envoyé.
- `HttpResponse.json(données, { status })` fabrique une réponse JSON, avec le bon en-tête
  `Content-Type`. Sans `status`, c’est 200.
- `setupServer(...handlers)` prépare l’interception, sans encore l’activer.

### Le cycle de vie dans le fichier de préparation

```js
// src/test/setup.js — exécuté avant chaque fichier de test
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { server } from './server.js';

// Active les avertissements act(...) de React (voir leçon 2).
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));

afterEach(() => {
  cleanup();
  server.resetHandlers(); // retire les surcharges ajoutées par server.use
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

afterAll(() => server.close());
```

Trois étapes, recommandées par la documentation de MSW pour tout lanceur de tests :

1. `server.listen()` **avant** tous les tests active l’interception ;
2. `server.resetHandlers()` **après chaque** test retire les handlers ajoutés par un test,
   pour que le suivant reparte des handlers de départ ;
3. `server.close()` **à la fin** restaure les modules d’origine.

### Une requête sans handler : `onUnhandledFrame`

Que se passe-t-il si le code appelle une adresse pour laquelle aucun handler n’existe ? Trois
stratégies :

- `'warn'` (par défaut) : MSW affiche un avertissement **et laisse partir la requête vers le
  vrai réseau** ;
- `'bypass'` : même chose, en silence ;
- `'error'` : MSW affiche une erreur et **bloque** la requête, dont la promesse est rejetée.

Choisis `'error'` dans les tests : une requête réelle rendrait le test dépendant d’un serveur
extérieur, lent et imprévisible. Voici la sortie pour une application qui charge
`/api/workshops` sans handler correspondant, avec l’option correcte :

```text
stderr | src/App.test.jsx > affiche une erreur de chargement
[MSW] Error: intercepted a request without a matching request handler:

  • GET /api/workshops

If you still wish to intercept this unhandled request, please create a request handler for it.
Read more: https://mswjs.io/docs/http/intercepting-requests
```

Et avec l’ancien nom `onUnhandledRequest: 'error'` :

```text
[MSW] Warning: intercepted a request without a matching request handler:

  • GET /api/workshops
```

« Warning » au lieu de « Error » : l’option a été ignorée, la stratégie par défaut s’applique,
et la requête est partie vers `http://localhost:3000`. Remarque aussi que, dans les deux cas,
ce test-là **passait** : il attendait un message d’erreur, et l’application en affichait un…
pour une autre raison. Lis donc la sortie de tes tests, pas seulement leur couleur ; la leçon 4
montre comment faire échouer automatiquement un test qui émet une requête imprévue.

## Réécrire les tests d’intégration avec MSW

Chaque test part des handlers de départ et **surcharge** seulement ce qui le concerne avec
`server.use(...)`. Le handler ajouté passe devant les autres, puis `resetHandlers` le retire.

```jsx
// src/App.test.jsx — tests d’intégration de l’application, réseau simulé par MSW
import { act, render, screen, waitForElementToBeRemoved, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw/utils/delay';
import { describe, expect, it, vi } from 'vitest';
import App from './App.jsx';
import { server } from './test/server.js';

async function registerAwa(user) {
  await user.type(screen.getByRole('textbox', { name: 'Nom' }), 'Awa Diallo');
  await user.type(screen.getByRole('textbox', { name: 'Adresse électronique' }), 'awa@example.fr');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Atelier' }), 'Réparer son vélo');
  await user.click(screen.getByRole('button', { name: 'M’inscrire' }));
}

describe('App', () => {
  it('affiche le chargement, puis les ateliers', async () => {
    server.use(
      http.get('/api/workshops', async () => {
        await delay(100);
        return HttpResponse.json([
          { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 },
        ]);
      }),
    );
    render(<App />);

    await waitForElementToBeRemoved(() => screen.queryByText('Chargement des ateliers…'));
    expect(screen.getByRole('heading', { name: 'Réparer son vélo' })).toBeInTheDocument();
  });

  it('affiche le message du serveur en cas d’erreur 500', async () => {
    server.use(
      http.get('/api/workshops', () =>
        HttpResponse.json({ error: 'Panne simulée' }, { status: 500 }),
      ),
    );
    render(<App />);

    expect(await screen.findByText('Erreur : Panne simulée')).toBeInTheDocument();
  });

  it('explique une panne de réseau', async () => {
    server.use(http.get('/api/workshops', () => HttpResponse.error()));
    render(<App />);

    expect(
      await screen.findByText('Erreur : Le serveur est injoignable. Réessaie dans un instant.'),
    ).toBeInTheDocument();
  });

  it('inscrit une personne et met à jour les places', async () => {
    const user = userEvent.setup();
    let sentBody;
    server.use(
      http.post('/api/registrations', async ({ request }) => {
        sentBody = await request.json();
        return HttpResponse.json({ id: 9, workshopId: 1, seatsLeft: 2 }, { status: 201 });
      }),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Réparer son vélo' });

    await registerAwa(user);

    expect(
      await screen.findByText('Inscription enregistrée pour « Réparer son vélo ».'),
    ).toHaveRole('status');
    const bike = screen.getByRole('heading', { name: 'Réparer son vélo' }).closest('li');
    expect(within(bike).getByText('2 place(s) restante(s)')).toBeInTheDocument();
    expect(sentBody).toEqual({ name: 'Awa Diallo', email: 'awa@example.fr', workshopId: 1 });
  });

  it('signale un atelier devenu complet', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/registrations', () =>
        HttpResponse.json({ error: 'Cet atelier est complet.' }, { status: 409 }),
      ),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Réparer son vélo' });

    await registerAwa(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur : Cet atelier est complet.');
    expect(screen.getByRole('textbox', { name: 'Nom' })).toHaveValue('Awa Diallo');
  });

  it('retire la confirmation au bout de 5 secondes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    await screen.findByRole('heading', { name: 'Réparer son vélo' });
    await registerAwa(user);
    const message = 'Inscription enregistrée pour « Réparer son vélo ».';
    expect(await screen.findByText(message)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByText(message)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });
});
```

```bash
npx vitest run src/App.test.jsx --reporter=verbose
```

```text
 ✓ src/App.test.jsx > App > affiche le chargement, puis les ateliers 221ms
 ✓ src/App.test.jsx > App > affiche le message du serveur en cas d’erreur 500 13ms
 ✓ src/App.test.jsx > App > explique une panne de réseau 9ms
 ✓ src/App.test.jsx > App > inscrit une personne et met à jour les places 169ms
 ✓ src/App.test.jsx > App > signale un atelier devenu complet 130ms
 ✓ src/App.test.jsx > App > retire la confirmation au bout de 5 secondes 132ms

 Test Files  1 passed (1)
      Tests  6 passed (6)
```

Les tests de `RegistrationForm.test.jsx` de la leçon 2 continuent de passer : `vi.stubGlobal`
remplace `fetch` entièrement pendant ces tests, MSW n’est donc pas consulté. Tu peux les
réécrire avec `server.use` pour uniformiser ; c’est l’objet de l’exercice 2.

### Ce que chaque test illustre

- **Chargement** : `delay(100)` retarde la réponse de 100 ms, ce qui laisse le temps de voir
  l’état « Chargement… ». `waitForElementToBeRemoved` attend sa disparition. Sans délai, la
  réponse arrive si vite que l’état intermédiaire est parfois invisible : on ne peut pas tester
  ce qu’on ne laisse pas exister.
- **Erreur HTTP** : `HttpResponse.json(…, { status: 500 })`. `fetch` ne rejette pas sur un 500 ;
  c’est `apiRequest` qui lit `response.ok`. Le test vérifie donc aussi ce module.
- **Panne de réseau** : `HttpResponse.error()` simule une connexion impossible. `fetch` rejette
  avec une `TypeError`, que `describeError` traduit. C’est le cas « serveur arrêté » ou « Wi-Fi
  coupé », impossible à provoquer proprement autrement.
- **Corps envoyé** : le handler mémorise `await request.json()` dans `sentBody`, puis le test le
  compare. On vérifie ce qui **sort** de l’application, au format JSON réel, et non les
  arguments d’une fonction interne.
- **Réponse 409** : l’erreur générale s’affiche dans `role="alert"`, et la saisie est conservée
  (`toHaveValue('Awa Diallo')`), pour que la personne n’ait pas à tout retaper.

:::warning[Un handler qui accepte tout ne vérifie rien]
Un handler `http.post('/api/registrations', () => HttpResponse.json(ok, { status: 201 }))`
répond la même chose quel que soit le corps reçu. Un test qui s’appuie seulement sur lui
passerait si le formulaire envoyait `workshopId: "1"` (une chaîne) au lieu de `1`, alors que
le vrai serveur répondrait 400. Vérifie le corps reçu dans **au moins un** test, comme
`sentBody` ci-dessus.
:::

## Maîtriser le temps

Le message de confirmation disparaît après 5 secondes. Attendre vraiment 5 secondes rendrait
la suite lente, et une attente fixe est une source classique de tests fragiles. Dans la
compétence « Tester son code », tu as utilisé `t.mock.timers` de `node:test`. Vitest fournit
l’équivalent : **`vi.useFakeTimers()`** remplace `setTimeout`, `setInterval`, `Date` et
consorts par des versions dont le temps n’avance que sur ordre, avec
`vi.advanceTimersByTime(ms)`.

Trois difficultés se combinent avec React et Testing Library ; chacune a été rencontrée en
écrivant le dernier test ci-dessus.

### 1. `findBy` et `waitFor` reposent sur des minuteurs

Avec `vi.useFakeTimers()` seul, dès le premier `await screen.findByRole(…)`, le test reste
bloqué jusqu’au délai maximal de Vitest (5 secondes par défaut) et échoue avec
`TestTimeoutError: Test timed out in 5000ms.` Testing Library utilise
`setTimeout` pour ses attentes ; elle sait reconnaître les faux minuteurs de Jest, mais pas
ceux de Vitest, et son minuteur ne se déclenche donc jamais.

La solution : **`vi.useFakeTimers({ shouldAdvanceTime: true })`**. Le faux temps avance
alors aussi tout seul, au rythme du vrai, ce qui débloque les attentes de Testing Library, tout
en te laissant faire des bonds avec `vi.advanceTimersByTime`.

Contrepartie : quelques millisecondes réelles s’ajoutent à tes bonds. Vérifie donc avec une
**marge** : « encore visible à 4 000 ms », « disparu à 5 000 ms », et non « visible à 4 999 ms ».
Essai fait : la vérification à 4 999 ms échouait, car le temps réel écoulé depuis l’apparition
du message s’ajoutait au bond.

### 2. `user-event` attend entre ses actions

`user-event` marque de courtes pauses entre les événements qu’il produit, avec `setTimeout`.
Sous faux minuteurs, il faut lui dire comment faire avancer le temps :

```jsx
const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
```

Si tu passes cette option **sans** avoir activé les faux minuteurs, Vitest refuse :
`A function to advance timers was called but the timers APIs are not mocked.`

### 3. Avancer le temps déclenche des mises à jour React

`vi.advanceTimersByTime(5000)` exécute le `setTimeout` de `App`, qui appelle `setNotice(null)`.
C’est une mise à jour d’état provoquée par **toi**, hors de toute fonction de Testing Library :
il faut l’envelopper dans `act`. Essai fait sans `act` :

```jsx
vi.advanceTimersByTime(5000);
expect(screen.queryByText(message)).not.toBeInTheDocument();
```

```text
stderr | src/App.test.jsx > App > retire la confirmation au bout de 5 secondes
An update to App inside a test was not wrapped in act(...).

Error: expect(element).not.toBeInTheDocument()
expected document not to contain element, found <p
  role="status"
>
  Inscription enregistrée pour « Réparer son vélo ».
</p> instead
```

L’avertissement de la leçon 2 réapparaît, et cette fois le test **échoue** : React n’a pas
encore appliqué la mise à jour quand `expect` lit le DOM. Avec
`act(() => vi.advanceTimersByTime(5000))`, React applique tout avant de rendre la main.

### Remettre les vrais minuteurs

Les faux minuteurs restent actifs jusqu’à `vi.useRealTimers()`. Le fichier de préparation
l’appelle après chaque test : un test qui oublierait de le faire ne contaminera pas le suivant.

### Figer la date

`vi.setSystemTime(new Date('2027-01-13T09:30:00Z'))`, après `vi.useFakeTimers()`, fixe ce que
renvoient `Date.now()` et `new Date()`. C’est l’outil pour tester un affichage qui dépend du
jour, comme « dans 3 jours » ; la leçon 4 y revient.

## Pièges courants

1. **`onUnhandledRequest`** avec MSW 3 : ignoré sans erreur, les requêtes imprévues partent sur
   le réseau. Le nom actuel est `onUnhandledFrame`.
2. **Oublier `server.resetHandlers()`** : une surcharge `server.use` d’un test s’applique aux
   suivants, qui deviennent dépendants de l’ordre.
3. **Une doublure qui répond trop vite** pour tester un état intermédiaire : utilise `delay`, ou
   une réponse gardée en suspens (exercice 1).
4. **Un handler qui ignore la requête** : il « valide » n’importe quel corps envoyé. Vérifie ce
   qui part au moins une fois.
5. **`vi.useFakeTimers()` sans `shouldAdvanceTime`** avec `findBy` : test bloqué jusqu’au délai
   maximal.
6. **Avancer le temps sans `act`** : avertissement et DOM pas encore à jour.
7. **Vérifier à la milliseconde près** avec `shouldAdvanceTime` : prévois une marge.

## Exercices

### Exercice 1 — Un double clic pendant l’envoi

Écris un test d’intégration qui prouve qu’un double clic sur « M’inscrire » n’envoie
**qu’une** requête, et que le bouton annonce « Inscription… » avec `aria-disabled="true"`
pendant l’envoi. Le piège : si la réponse arrive instantanément, le second clic tombe sur un
formulaire déjà vidé, et le test passe même sans garde. Vérifie ensuite que ton test échoue
quand tu retires la ligne `if (isSubmitting) return;`.

:::solution
```jsx
it('n’envoie qu’une inscription en cas de double clic', async () => {
  const user = userEvent.setup();
  let calls = 0;
  let respond;
  server.use(
    http.post('/api/registrations', () => {
      calls += 1;
      // La réponse n’arrivera que quand le test appellera respond().
      return new Promise((resolve) => {
        respond = () =>
          resolve(HttpResponse.json({ id: 1, workshopId: 1, seatsLeft: 2 }, { status: 201 }));
      });
    }),
  );
  render(<App />);
  await screen.findByRole('heading', { name: 'Réparer son vélo' });
  await user.type(screen.getByRole('textbox', { name: 'Nom' }), 'Awa Diallo');
  await user.type(screen.getByRole('textbox', { name: 'Adresse électronique' }), 'awa@example.fr');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Atelier' }), 'Réparer son vélo');

  await user.dblClick(screen.getByRole('button', { name: 'M’inscrire' }));

  const button = screen.getByRole('button', { name: 'Inscription…' });
  expect(button).toHaveAttribute('aria-disabled', 'true');
  expect(calls).toBe(1);
  respond();
  expect(
    await screen.findByText('Inscription enregistrée pour « Réparer son vélo ».'),
  ).toBeInTheDocument();
  expect(calls).toBe(1);
});
```

- Le résolveur renvoie une **promesse en suspens** : MSW attend qu’elle soit tenue avant de
  répondre. Pendant le double clic, la requête est donc « en vol », comme sur un réseau lent.
- On compte les requêtes **reçues par le faux serveur** (`calls`) : c’est ce qui compte pour
  l’API, quelle que soit la façon dont le composant appelle `fetch`.
- Vérification faite : sans la garde, le test échoue avec
  `AssertionError: expected 2 to be 1`. `aria-disabled` n’empêche pas un clic, contrairement à
  `disabled` : c’est la garde qui protège.
:::

### Exercice 2 — L’erreur de champ renvoyée par le serveur

Le serveur peut refuser une adresse avec un 400 et
`{ "error": "Données invalides", "fields": { "email": "Adresse électronique invalide." } }`.
Écris un test qui vérifie que ce message s’affiche **relié** au champ, puis qu’il disparaît
dès que la personne modifie l’adresse.

:::solution
```jsx
it('affiche sous le champ l’erreur renvoyée par le serveur', async () => {
  const user = userEvent.setup();
  server.use(
    http.post('/api/registrations', () =>
      HttpResponse.json(
        { error: 'Données invalides', fields: { email: 'Adresse électronique invalide.' } },
        { status: 400 },
      ),
    ),
  );
  render(<App />);
  await screen.findByRole('heading', { name: 'Réparer son vélo' });
  await user.type(screen.getByRole('textbox', { name: 'Nom' }), 'Awa Diallo');
  await user.type(screen.getByRole('textbox', { name: 'Adresse électronique' }), 'awa@example.fr');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Atelier' }), 'Réparer son vélo');
  await user.click(screen.getByRole('button', { name: 'M’inscrire' }));

  const email = await screen.findByRole('textbox', {
    name: 'Adresse électronique',
    description: 'Erreur : Adresse électronique invalide.',
  });
  expect(email).toBeInvalid();

  await user.type(email, 'x');
  expect(email).not.toHaveAccessibleDescription();
  expect(email).toBeValid();
});
```

- `findByRole` avec `description` attend que le champ porte **cette** description : on prouve
  à la fois l’affichage et la liaison `aria-describedby`.
- Taper un caractère déclenche `handleChange`, qui efface l’erreur du serveur pour ce champ ;
  l’adresse reste valide côté client, donc plus aucune description.
:::

### Exercice 3 — Une panne pendant l’envoi

Simule une coupure de réseau sur `POST /api/registrations`. Que doit afficher l’application ?
Le bouton doit-il redevenir utilisable ? Écris le test.

:::solution
```jsx
it('signale une coupure pendant l’envoi', async () => {
  const user = userEvent.setup();
  server.use(http.post('/api/registrations', () => HttpResponse.error()));
  render(<App />);
  await screen.findByRole('heading', { name: 'Réparer son vélo' });
  await user.type(screen.getByRole('textbox', { name: 'Nom' }), 'Awa Diallo');
  await user.type(screen.getByRole('textbox', { name: 'Adresse électronique' }), 'awa@example.fr');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Atelier' }), 'Réparer son vélo');
  await user.click(screen.getByRole('button', { name: 'M’inscrire' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Erreur : Le serveur est injoignable. Réessaie dans un instant.',
  );
  expect(screen.getByRole('button', { name: 'M’inscrire' })).toHaveAttribute(
    'aria-disabled',
    'false',
  );
});
```

`fetch` rejette avec une `TypeError`, `describeError` la traduit, et le bloc `finally` remet
`isSubmitting` à `false` : le bouton reprend son nom et redevient utilisable. Sans `finally`
(si `setIsSubmitting(false)` n’était appelé qu’en cas de succès), ce test échouerait : le
bouton resterait « Inscription… ».
:::

## Récapitulatif

- Une doublure de `fetch` (`vi.stubGlobal`, `vi.spyOn`) dépend de la façon dont le code appelle
  le réseau ; MSW simule **les requêtes** et laisse le code intact.
- MSW 3 : `http` et `HttpResponse` depuis `msw/http`, `delay` depuis `msw/utils/delay`,
  `setupServer` depuis `msw/node`.
- Cycle de vie : `server.listen({ onUnhandledFrame: 'error' })` avant tout,
  `server.resetHandlers()` après chaque test, `server.close()` à la fin. L’ancien
  `onUnhandledRequest` est ignoré en version 3.
- `server.use(...)` surcharge un handler pour un test ; `HttpResponse.json(corps, { status })`,
  `HttpResponse.error()` pour une panne de réseau, `delay(ms)` ou une promesse en suspens pour
  un état intermédiaire ; `await request.json()` pour vérifier ce qui est envoyé.
- Faux minuteurs avec Testing Library : `vi.useFakeTimers({ shouldAdvanceTime: true })`,
  `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`,
  `act(() => vi.advanceTimersByTime(ms))`, des vérifications avec marge, et
  `vi.useRealTimers()` après chaque test.
