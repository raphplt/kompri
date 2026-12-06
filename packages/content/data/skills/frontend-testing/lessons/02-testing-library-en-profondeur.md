---
title: Testing Library en profondeur
summary: Choisir la requête la plus proche de l’utilisateur, lire un échec, attendre sans waitFor partout, piloter clavier et souris avec user-event plutôt que fireEvent, et comprendre puis faire disparaître proprement l’avertissement act(...).
durationMinutes: 75
sources:
  - title: Testing Library — About Queries (priorité des requêtes)
    url: https://testing-library.com/docs/queries/about/
  - title: Testing Library — Async Methods (findBy, waitFor)
    url: https://testing-library.com/docs/dom-testing-library/api-async
  - title: Testing Library — user-event
    url: https://testing-library.com/docs/user-event/intro
  - title: React — act
    url: https://react.dev/reference/react/act
---

## Ce que tu sais déjà, et ce qui manque

Rappel de la compétence « React : données et formulaires » : `render` affiche un composant dans
le DOM de jsdom ; `screen.getByRole('button', { name: '…' })` le retrouve comme un utilisateur ;
`getBy` exige l’élément maintenant, `queryBy` renvoie `null` s’il est absent, `await findBy`
attend qu’il apparaisse ; `userEvent.setup()` puis `await user.click / type / tab` simulent une
personne.

Ces bases suffisent pour des tests simples. Sur une vraie application, d’autres questions se
posent vite : quelle requête choisir quand plusieurs conviennent ? Comment comprendre un échec
sans lire tout le DOM ? Quand utiliser `waitFor`, et quand surtout pas ? Pourquoi `fireEvent`
fait-il passer des tests qui devraient échouer ? Et que veut dire ce long avertissement
`act(...)` qui s’affiche parfois en rouge ? Cette leçon y répond sur le formulaire
d’inscription du projet `ateliers`.

## Choisir la requête : l’ordre de préférence

La documentation de Testing Library classe les requêtes de la plus proche à la plus éloignée de
l’expérience d’un utilisateur.

| Rang | Requête | Quand l’utiliser |
| --- | --- | --- |
| 1 | `ByRole` | presque toujours : bouton, lien, champ, titre, liste, région… avec son **nom accessible** |
| 2 | `ByLabelText` | un champ de formulaire par son étiquette, si `ByRole` est malcommode |
| 3 | `ByPlaceholderText` | seulement si le champ n’a pas d’étiquette (ce qui est déjà un défaut) |
| 4 | `ByText` | un contenu non interactif : un paragraphe, un message |
| 5 | `ByDisplayValue` | un champ par la valeur qu’il contient |
| 6 | `ByAltText`, `ByTitle` | une image par son `alt`, un élément par son `title` |
| 7 | `ByTestId` | en dernier recours, quand rien de perceptible ne désigne l’élément |

### `ByRole` et ses options

```jsx
screen.getByRole('button', { name: 'M’inscrire' }); // nom exact
screen.getByRole('heading', { name: /vélo/i }); // expression régulière, sans casse
screen.getAllByRole('heading', { level: 3 }); // seulement les h3
screen.getByRole('textbox', { name: 'Nom', description: /Erreur/ }); // description accessible
screen.getByRole('option', { name: 'Réparer son vélo', selected: true }); // option choisie
```

- `name` est le **nom accessible** : le texte d’un bouton, l’étiquette d’un champ, le contenu
  d’un titre. Une chaîne doit correspondre exactement (les espaces multiples sont normalisés) ;
  une expression régulière autorise une correspondance partielle.
- `level` filtre les titres par niveau (`h1` = 1, `h3` = 3).
- `description` filtre sur la description accessible (`aria-describedby`) : c’est ainsi qu’on
  vérifie qu’un message d’erreur est **relié** à son champ.
- D’autres options reflètent des états ARIA : `checked`, `pressed`, `selected`, `expanded`.

Une conséquence utile : un champ sans étiquette **n’a pas de nom accessible**, et
`getByRole('textbox', { name: 'Nom' })` échoue. Essai fait avec
`<input placeholder="Nom" />` : `ByRole` ne le trouve pas, `getByPlaceholderText('Nom')` le
trouve. Le test vient de te signaler un défaut d’accessibilité, puisqu’un texte indicatif
disparaît dès qu’on tape et n’est pas une étiquette.

### Quand `ByTestId` est acceptable

Un attribut `data-testid` est invisible pour l’utilisateur : un test qui ne passe que par lui
ne vérifie ni le texte, ni le rôle, ni l’étiquette. Il reste légitime pour un élément sans rôle
ni texte stable : un graphique dessiné dans un `canvas`, un conteneur dont seul le nombre
d’enfants compte. Si tu l’utilises pour un bouton ou un champ, demande-toi d’abord pourquoi
`ByRole` ne le trouve pas : c’est souvent un bouton fait avec un `div`, ou un champ sans
étiquette.

## Lire un échec et explorer le DOM

Quand une requête `ByRole` échoue, Testing Library liste **tous les rôles accessibles** de la
page, avec leur nom. Ce test cherche un bouton « Envoyer » qui n’existe pas :

```jsx
render(<RegistrationForm workshops={workshops} onRegistered={() => {}} />);
screen.getByRole('button', { name: 'Envoyer' });
```

```text
TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Envoyer"

Here are the accessible roles:

  heading:

  Name "S’inscrire":
  <h2 />

  --------------------------------------------------
  textbox:

  Name "Nom":
  <input
    autocomplete="name"
    id="name"
    name="name"
    type="text"
    value=""
  />

  Name "Adresse électronique":
  …
  --------------------------------------------------
  button:

  Name "M’inscrire":
  <button
    aria-disabled="false"
    type="submit"
  />
```

(extrait ; le DOM complet suit). La réponse est sous tes yeux : le bouton s’appelle
« M’inscrire ». Deux outils donnent la même vue à la demande :

- `screen.debug()` affiche le DOM actuel ; `screen.debug(element)` un seul élément ;
- `logRoles(container)`, importé de `@testing-library/react`, affiche la liste des rôles et
  des noms, comme ci-dessus.

Ils servent pendant l’écriture du test ; ne les laisse pas dans le code final.

## `get`, `query`, `find` et leurs variantes `All`

| Requête | 0 élément | 1 élément | plusieurs | Asynchrone |
| --- | --- | --- | --- | --- |
| `getBy…` | erreur | l’élément | erreur | non |
| `queryBy…` | `null` | l’élément | erreur | non |
| `findBy…` | rejet après le délai | l’élément | rejet | oui |
| `getAllBy…` | erreur | tableau | tableau | non |
| `queryAllBy…` | `[]` | tableau | tableau | non |
| `findAllBy…` | rejet après le délai | tableau | tableau | oui |

L’erreur « plusieurs éléments » est une protection : si la liste contient deux ateliers,
`getByRole('listitem')` échoue avec `Found multiple elements with the role "listitem"`.
Deux solutions : `getAllByRole('listitem')` si tu veux tous les éléments, ou **`within`** pour
chercher à l’intérieur d’une partie de la page.

```jsx
import { render, screen, within } from '@testing-library/react';

render(<WorkshopList workshops={workshops} />);
const kitchen = screen.getByRole('heading', { name: 'Cuisine anti-gaspillage' }).closest('li');
expect(within(kitchen).getByText('Complet')).toBeInTheDocument();
```

`within(élément)` renvoie les mêmes requêtes que `screen`, limitées à cet élément. Ici, on
vérifie que « Complet » appartient à la bonne ligne, pas seulement qu’il existe quelque part.

## Attendre correctement

### `findBy` pour ce qui va apparaître

`findBy…` réessaie la requête jusqu’à ce qu’elle réussisse, pendant 1 seconde par défaut
(option `{ timeout: … }` en troisième argument pour un cas exceptionnel). Il couvre
l’essentiel des attentes : une réponse réseau, un message qui suit un clic.

### `waitForElementToBeRemoved` pour ce qui va disparaître

```jsx
render(<App />);
await waitForElementToBeRemoved(() => screen.queryByText('Chargement des ateliers…'));
```

Il échoue immédiatement si l’élément est **déjà** absent au départ, ce qui évite un test qui
passerait sans rien vérifier. On lui passe donc une fonction avec `queryBy`.

### `waitFor` pour une condition qui n’est pas un élément

`waitFor(fonction)` réexécute la fonction jusqu’à ce qu’elle **ne lève plus d’erreur**. Son bon
usage : attendre une condition que `findBy` ne sait pas exprimer, par exemple qu’une fonction
doublure ait été appelée.

```jsx
await waitFor(() =>
  expect(onRegistered).toHaveBeenCalledWith({ id: 7, workshopId: 1, seatsLeft: 2 }),
);
```

Trois mauvais usages, fréquents dans le code généré :

1. **`waitFor` avec `queryBy`.** `queryBy` ne lève jamais d’erreur : il renvoie `null`. La
   fonction réussit donc au premier essai et `waitFor` n’attend rien. Essai fait :
   `await waitFor(() => screen.queryByRole('heading', { name: 'Réparer son vélo' }))` passe
   alors que le serveur simulé répond 500 et que ce titre n’apparaîtra jamais.
2. **Des actions dans `waitFor`.** `waitFor(() => { user.click(bouton); expect(…) })` clique
   à chaque nouvel essai : le test fait autre chose que ce que tu crois. Les actions se font
   avant, les vérifications dedans.
3. **Plusieurs vérifications dans un seul `waitFor`.** Si la première échoue tant que la
   seconde n’est pas prête, l’échec final indique la mauvaise cause. Attends **une** condition,
   puis vérifie le reste avec `getBy` et `expect`.

Et une règle simple : `await waitFor(() => screen.getByText('…'))` est un `findByText` écrit
en plus long. Préfère `findBy`.

## `user-event` en profondeur

`@testing-library/user-event` reproduit la **suite d’événements** qu’un navigateur produit
pour une action réelle, et respecte ses règles. Une session se crée au début de chaque test
avec `userEvent.setup()` ; chaque action renvoie une promesse à attendre.

| Action | Ce qu’elle fait |
| --- | --- |
| `user.click(el)`, `user.dblClick(el)` | déplace le pointeur, presse, relâche, clique |
| `user.type(el, 'texte')` | clique dans le champ puis tape caractère par caractère |
| `user.type(el, 'Awa{Enter}')` | `{Enter}`, `{Backspace}`, `{Tab}` désignent des touches spéciales |
| `user.clear(el)` | sélectionne et efface le contenu d’un champ |
| `user.keyboard('texte')` | tape dans l’élément qui a le focus, sans cliquer |
| `user.tab()`, `user.tab({ shift: true })` | déplace le focus vers l’élément suivant ou précédent |
| `user.selectOptions(select, 'Libellé')` | choisit une option par son texte ou sa valeur |
| `user.hover(el)` | survole un élément |

### Pourquoi pas `fireEvent` ?

`fireEvent`, fourni par Testing Library, déclenche **un seul** événement DOM, sans rien de ce
qu’un navigateur ferait autour. Deux essais sur le formulaire du projet :

**Une limite de longueur.** Imagine qu’on ajoute `maxLength={2}` au champ « Nom » en confondant
« au moins 2 caractères » et « au plus 2 ». Deux tests :

```jsx
it('avec fireEvent', () => {
  render(<RegistrationForm workshops={workshops} onRegistered={() => {}} />);
  const name = screen.getByRole('textbox', { name: 'Nom' });
  fireEvent.change(name, { target: { value: 'Awa Diallo' } });
  expect(name).toHaveValue('Awa Diallo');
});

it('avec user-event', async () => {
  const user = userEvent.setup();
  render(<RegistrationForm workshops={workshops} onRegistered={() => {}} />);
  const name = screen.getByRole('textbox', { name: 'Nom' });
  await user.type(name, 'Awa Diallo');
  expect(name).toHaveValue('Awa Diallo');
});
```

```text
 ✓ avec fireEvent 84ms
 × avec user-event 65ms

Error: expect(element).toHaveValue(Awa Diallo)
Expected the element to have value:
  Awa Diallo
Received:
  Aw
```

`fireEvent.change` écrit directement la valeur : la limite est ignorée et le test passe.
`user.type` tape comme une personne et s’arrête à deux caractères, comme le ferait un
navigateur. Seul le second test révèle le bug.

**Une option désactivée.** `fireEvent.change(select, { target: { value: '2' } })` sélectionne
l’atelier complet, pourtant désactivé. `user.selectOptions(select, 'Cuisine anti-gaspillage
(complet)')` laisse la valeur à `''`, comme un vrai navigateur. Un test écrit avec `fireEvent`
peut donc « prouver » un parcours impossible.

Retiens : **`user-event` par défaut**, `fireEvent` seulement pour un événement que
`user-event` ne sait pas produire.

## Le formulaire testé de bout en bout… au clavier

Voici les tests du composant `RegistrationForm`, seul, avec un `fetch` simulé.

```jsx
// src/components/RegistrationForm.test.jsx — le formulaire seul, sans App
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import RegistrationForm from './RegistrationForm.jsx';

const workshops = [
  { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 },
  { id: 2, title: 'Cuisine anti-gaspillage', date: '2027-01-23', seatsLeft: 0 },
];

describe('RegistrationForm', () => {
  it('signale les erreurs et place le focus sur le premier champ invalide', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<RegistrationForm workshops={workshops} onRegistered={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'M’inscrire' }));

    const name = screen.getByRole('textbox', { name: 'Nom' });
    expect(name).toHaveFocus();
    expect(name).toBeInvalid();
    expect(name).toHaveAccessibleDescription('Erreur : Indique un nom d’au moins 2 caractères.');
    expect(screen.getByRole('combobox', { name: 'Atelier' })).toHaveAccessibleDescription(
      'Erreur : Choisis un atelier.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('se remplit et s’envoie entièrement au clavier', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 7, workshopId: 1, seatsLeft: 2 }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onRegistered = vi.fn();
    render(<RegistrationForm workshops={workshops} onRegistered={onRegistered} />);

    await user.tab(); // le focus arrive sur le premier champ
    expect(screen.getByRole('textbox', { name: 'Nom' })).toHaveFocus();
    await user.keyboard('Awa Diallo');
    await user.tab();
    await user.keyboard('awa@example.fr');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Atelier' }), 'Réparer son vélo');
    await user.type(screen.getByRole('textbox', { name: 'Adresse électronique' }), '{Enter}');

    await waitFor(() =>
      expect(onRegistered).toHaveBeenCalledWith({ id: 7, workshopId: 1, seatsLeft: 2 }),
    );
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/registrations');
    expect(JSON.parse(options.body)).toEqual({
      name: 'Awa Diallo',
      email: 'awa@example.fr',
      workshopId: 1,
    });
    expect(screen.getByRole('textbox', { name: 'Nom' })).toHaveValue('');
  });

  it('ne permet pas de choisir un atelier complet', async () => {
    const user = userEvent.setup();
    render(<RegistrationForm workshops={workshops} onRegistered={() => {}} />);
    const select = screen.getByRole('combobox', { name: 'Atelier' });

    await user.selectOptions(select, 'Cuisine anti-gaspillage (complet)');

    expect(select).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Cuisine anti-gaspillage (complet)' })).toBeDisabled();
  });
});
```

```bash
npx vitest run src/components/RegistrationForm.test.jsx --reporter=verbose
```

```text
 ✓ src/components/RegistrationForm.test.jsx > RegistrationForm > signale les erreurs et place le focus sur le premier champ invalide 91ms
 ✓ src/components/RegistrationForm.test.jsx > RegistrationForm > se remplit et s’envoie entièrement au clavier 147ms
 ✓ src/components/RegistrationForm.test.jsx > RegistrationForm > ne permet pas de choisir un atelier complet 12ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```

Ce que le deuxième test prouve, et qu’un test à la souris ne prouverait pas :

- `user.tab()` depuis le début de la page atteint le champ « Nom » : l’ordre de tabulation
  commence au bon endroit.
- `{Enter}` dans un champ **soumet le formulaire**, comme dans un navigateur (soumission
  implicite). Avec `fireEvent.keyDown(champ, { key: 'Enter' })`, rien ne serait envoyé :
  ce comportement vient du navigateur, et `fireEvent` ne le reproduit pas.
- `waitFor` attend une condition qui n’est pas un élément : l’appel de `onRegistered`, qui
  survient après la réponse.

La liste déroulante est choisie avec `selectOptions` : c’est la manière la plus fiable d’agir
sur un `select`, et elle respecte les options désactivées.

:::note[Un vrai bug trouvé par un test]
En écrivant un test proche de l’exercice 2 ci-dessous, une première version du formulaire a
échoué avec `Error: expect(element).toBeInvalid()`. Elle calculait
`{ ...validate(values), ...serverErrors }` : en tapant une lettre, `handleChange` plaçait
`name: undefined` dans `serverErrors`, et cette valeur **écrasait** l’erreur de validation. Un
nom d’une seule lettre n’était plus signalé. L’ordre a été inversé
(`{ ...serverErrors, ...validate(values) }`), et le test est passé. Un test qui tape comme une
personne trouve des défauts qu’on ne cherchait pas.
:::

## L’avertissement `act(...)`

### Ce qu’il signifie

React applique les mises à jour d’état par lots, au moment qu’il choisit. Dans un test, tu dois
vérifier l’écran **après** que React a terminé son travail. `act` est l’outil de React qui
délimite une interaction : tout ce qui est déclenché dedans est appliqué au DOM avant la suite.
`render`, les actions de `user-event`, `findBy` et `waitFor` l’utilisent déjà pour toi.

L’avertissement signifie : **un état a changé pendant le test, en dehors de tout `act`**. Le
plus souvent, une promesse (une réponse de `fetch`) s’est résolue alors que le test ne
l’attendait pas. Le test vérifie peut-être l’écran au mauvais moment.

### Le rendre visible

Testing Library active ce contrôle automatiquement **seulement** si les fonctions de test sont
globales, comme pour `cleanup`. Avec Vitest sans `globals: true`, React reste silencieux.
Ajoute cette ligne à `src/test/setup.js` :

```js
// Active les avertissements act(...) de React.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
```

C’est la variable que la documentation de React demande de définir dans un environnement de
test. Essai fait : sans elle, le test ci-dessous passe sans un mot ; avec elle, il passe aussi,
mais React prévient.

### Un exemple

```jsx
it('affiche le chargement puis la liste', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, workshops)));
  render(<App />);
  expect(screen.getByText('Chargement des ateliers…')).toBeInTheDocument();

  await new Promise((resolve) => setTimeout(resolve, 0)); // « laisser le temps » à fetch

  expect(screen.getByRole('heading', { name: 'Réparer son vélo' })).toBeInTheDocument();
});
```

```text
stderr | src/App.act.test.jsx > affiche le chargement puis la liste
An update to App inside a test was not wrapped in act(...).

When testing, code that causes React state updates should be wrapped into act(...):

act(() => {
  /* fire events that update state */
});
/* assert on the output */

This ensures that you're testing the behavior the user would see in the browser. Learn more at https://react.dev/link/wrap-tests-with-act
```

(le message apparaît deux fois, une par mise à jour : `setWorkshops` et `setStatus`). Le test
passe, **mais par chance** : il parie qu’un minuteur de 0 ms suffit pour que la réponse arrive.
Sur une machine chargée ou avec un vrai délai, il échouera.

### Le résoudre proprement

La bonne correction n’est presque jamais d’ajouter `act` toi-même : c’est d’**attendre l’état
final** avec les outils de Testing Library, qui enveloppent déjà leur attente dans `act`.

```jsx
it('affiche le chargement puis la liste', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, workshops)));
  render(<App />);
  expect(screen.getByText('Chargement des ateliers…')).toBeInTheDocument();

  expect(await screen.findByRole('heading', { name: 'Réparer son vélo' })).toBeInTheDocument();
});
```

Plus d’avertissement, plus de pari sur le temps. Les causes habituelles et leur remède :

| Cause | Remède |
| --- | --- |
| une réponse arrive après la dernière vérification | `await findBy…` sur ce que la réponse affiche |
| une action `user.…` sans `await` | ajouter `await` |
| une attente « maison » (`setTimeout`, promesse vide) | la remplacer par `findBy` ou `waitFor` |
| un minuteur que **tu** fais avancer (leçon 3) | envelopper l’avance dans `act(() => …)` |

Envelopper `render` ou `user.click` dans `act` est inutile : ils le font déjà. Et cacher
l’avertissement (en filtrant `console.error`) revient à débrancher une alarme.

## Pièges courants

1. **`getByTestId` partout** : le test ne vérifie plus ce que perçoit l’utilisateur, et ne
   remarque pas un bouton sans nom ou un champ sans étiquette.
2. **`waitFor` + `queryBy`** : `waitFor` n’attend rien, le test passe toujours.
3. **`fireEvent` pour simuler une saisie** : limites, options désactivées et soumission par
   Entrée sont ignorées ; le test valide un parcours impossible.
4. **Oublier `await`** devant `findBy` ou `user.…` : vérification faite trop tôt, ou jamais.
5. **`getByRole` qui échoue sur un champ** : avant de passer à `ByTestId`, lis la liste des
   rôles. Il manque probablement une étiquette.
6. **Masquer l’avertissement `act`** au lieu d’attendre l’état final.

## Exercices

### Exercice 1 — Réparer un test généré

Ce test passe. Liste ses défauts, puis réécris-le avec les bonnes pratiques de la leçon.

```jsx
it('valide le nom', async () => {
  const { container } = render(<RegistrationForm workshops={workshops} onRegistered={() => {}} />);
  fireEvent.click(container.querySelector('button'));
  fireEvent.change(container.querySelector('#name'), { target: { value: 'Awa' } });
  await waitFor(() => screen.queryByText('Erreur : Indique un nom d’au moins 2 caractères.'));
  expect(container.querySelector('#name-error')).toBeNull();
});
```

:::solution
Défauts :

- **Sélecteurs CSS** (`button`, `#name`, `#name-error`) : ils dépendent d’identifiants
  internes et ne vérifient ni le nom du bouton, ni l’étiquette du champ.
- **`fireEvent`** : pas de focus, pas de frappe, pas de limite de longueur.
- **`waitFor` + `queryBy`** : la ligne n’attend rien et ne vérifie rien.
- **Rien ne prouve que l’erreur est apparue** avant d’être corrigée : si le composant
  n’affichait jamais d’erreur, le test passerait.

Réécriture :

```jsx
it('efface l’erreur dès que le nom devient valide', async () => {
  const user = userEvent.setup();
  render(<RegistrationForm workshops={workshops} onRegistered={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'M’inscrire' }));
  const name = screen.getByRole('textbox', { name: 'Nom' });
  expect(name).toHaveAccessibleDescription('Erreur : Indique un nom d’au moins 2 caractères.');

  await user.type(name, 'A');
  expect(name).toBeInvalid(); // une lettre ne suffit pas

  await user.type(name, 'wa');
  expect(name).toBeValid();
  expect(name).not.toHaveAccessibleDescription();
});
```

- On vérifie d’abord l’état d’erreur, **puis** sa disparition : le test échoue si l’un des deux
  manque.
- L’étape « une lettre » protège contre le bug décrit dans l’encadré de la leçon.
- `not.toHaveAccessibleDescription()` sans argument vérifie qu’**aucune** description n’est
  reliée au champ. `toBeValid()` vérifie que `aria-invalid` a disparu.
:::

### Exercice 2 — Corriger un avertissement `act`

Ce test passe, mais affiche deux fois l’avertissement
`An update to App inside a test was not wrapped in act(...)`. Son auteur propose
d’envelopper `render(<App />)` dans `act`. Explique pourquoi
c’est inutile, ce que le test fait de travers, puis corrige-le.

```jsx
it('réessaie après une erreur', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(500, { error: 'Panne simulée' }))
    .mockResolvedValueOnce(jsonResponse(200, workshops));
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<App />);
  await new Promise((resolve) => setTimeout(resolve, 10));
  await user.click(screen.getByRole('button', { name: 'Réessayer' }));
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(screen.getByRole('heading', { name: 'Réparer son vélo' })).toBeInTheDocument();
});
```

:::solution
`render` utilise déjà `act` : l’envelopper ne change rien. L’avertissement signale une mise à
jour d’état survenue **en dehors** de toute attente de Testing Library : ici, la réponse 500
arrive pendant la pause « maison » de 10 ms, et `setLoadError`, `setStatus` s’exécutent sans
`act`. Le test parie en plus que 10 ms suffisent, deux fois : sur une machine lente, il
échouera.

Correction : attendre ce que l’utilisateur doit voir, à chaque étape.

```jsx
it('réessaie après une erreur', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(500, { error: 'Panne simulée' }))
    .mockResolvedValueOnce(jsonResponse(200, workshops));
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<App />);

  await user.click(await screen.findByRole('button', { name: 'Réessayer' }));

  expect(await screen.findByRole('heading', { name: 'Réparer son vélo' })).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
```

Plus d’avertissement : `findByRole` attend le bouton (donc la réponse 500), puis le titre (donc
la seconde réponse), dans `act`. La dernière ligne prouve que le bouton a bien relancé une
requête.
:::

### Exercice 3 — Prouver l’utilité de `user-event`

Ajoute temporairement `disabled` au champ « Adresse électronique ». Écris deux versions d’un
test qui remplit ce champ : l’une avec `fireEvent.change`, l’autre avec `user.type`, et qui
vérifient `toHaveValue('awa@example.fr')`. Laquelle échoue, et que te dit-elle ? Retire
`disabled`.

:::solution
La version `fireEvent.change` passe : elle écrit la valeur même dans un champ désactivé. La
version `user.type` échoue (`Received:` vide), car une personne ne peut pas taper dans un champ
désactivé. C’est le test `user-event` qui décrit la réalité : avec `fireEvent`, un champ
bloqué par erreur passerait inaperçu jusqu’en production.
:::

## Récapitulatif

- Ordre des requêtes : `ByRole` (avec `name`, et `level`, `description`, états ARIA), puis
  `ByLabelText`, `ByText`… et `ByTestId` en dernier recours.
- Un échec de `ByRole` liste les rôles et noms disponibles ; `screen.debug()` et `logRoles`
  donnent la même vue à la demande.
- `getBy` maintenant, `queryBy` pour une absence, `await findBy` pour ce qui arrive ; `All`
  pour plusieurs éléments ; `within` pour limiter la recherche.
- `waitForElementToBeRemoved` pour ce qui disparaît ; `waitFor` pour une condition qui n’est pas
  un élément, une seule, sans action dedans, jamais avec `queryBy`.
- `user-event` (`setup`, `click`, `type` avec `{Enter}`, `clear`, `keyboard`, `tab`,
  `selectOptions`) respecte les règles du navigateur ; `fireEvent` les contourne et masque des
  bugs.
- L’avertissement `act(...)` signale une mise à jour non attendue. Active-le avec
  `globalThis.IS_REACT_ACT_ENVIRONMENT = true`, et corrige-le en attendant l’état final, pas
  en ajoutant `act` partout.
