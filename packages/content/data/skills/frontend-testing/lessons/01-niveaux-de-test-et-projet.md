---
title: Choisir le niveau de test et préparer le projet
summary: Distinguer test de composant, test d’intégration et test de bout en bout selon leur coût, leur vitesse, leur confiance et leur fragilité, savoir ce qu’on ne teste pas, puis installer l’application fil rouge et ses premiers tests.
durationMinutes: 70
sources:
  - title: Testing Library — Guiding Principles
    url: https://testing-library.com/docs/guiding-principles
  - title: Testing Library — jest-dom
    url: https://testing-library.com/docs/ecosystem-jest-dom/
  - title: Vitest — Getting Started
    url: https://vitest.dev/guide/
---

## Le problème : quels tests écrire pour une interface ?

Dans la compétence « React : données et formulaires », tu as appris à tester un composant avec
Vitest, jsdom, Testing Library et `user-event` : afficher le composant, le retrouver par rôle,
simuler `fetch`, piloter un formulaire et vérifier qu’un test échoue quand le code est faux. Tu
sais donc **écrire** un test d’interface.

Il reste des questions que ces outils ne tranchent pas pour toi :

- ce scénario, faut-il le vérifier sur un composant seul, sur toute l’application avec un faux
  réseau, ou dans un vrai navigateur relié à un vrai serveur ?
- pourquoi un test vert aujourd’hui échoue-t-il demain sans que le code ait changé ?
- comment savoir qu’une page reste utilisable au clavier et avec un lecteur d’écran ?

Cette compétence répond à ces questions en cinq étapes : choisir le niveau de test (cette
leçon), approfondir Testing Library (leçon 2), simuler le réseau et le temps (leçon 3), écrire
des tests fiables (leçon 4), tester de bout en bout avec Playwright (leçon 5) et automatiser des
vérifications d’accessibilité (leçon 6). Tout se fait sur une même petite application, donnée
en entier plus bas.

## Trois niveaux de test pour une interface

Dans la compétence « Tester son code », tu as rencontré trois familles : unitaire, intégration,
bout en bout. Pour une interface, on les décline ainsi.

| Niveau | Ce qui est réel | Ce qui est simulé | Outil dans ce parcours |
| --- | --- | --- | --- |
| **Composant** | un composant, ses props, ses événements | tout le reste (parent, réseau) | Vitest + Testing Library |
| **Intégration** | plusieurs composants ensemble, leur état partagé, le code d’appel à l’API | le réseau (réponses préparées) et le navigateur (jsdom) | Vitest + Testing Library + doublure réseau |
| **Bout en bout** | un vrai navigateur, l’application construite, le vrai serveur | rien, ou seulement une réponse précise qu’on force | Playwright |

Prenons trois exemples tirés de l’application de cette compétence :

- **« La liste affiche “Complet” pour un atelier sans place »** : une règle d’affichage d’un seul
  composant. Un test de composant suffit : on lui donne une liste, on lit ce qu’il affiche.
- **« Après une inscription, le nombre de places de l’atelier diminue »** : le formulaire
  envoie, la réponse remonte au parent, le parent met à jour la liste. Trois morceaux
  coopèrent : c’est un test d’intégration.
- **« Une personne s’inscrit depuis son navigateur »** : la page construite par Vite, servie
  par Express, le JSON qui transite réellement, le rendu d’un vrai moteur de navigateur. Seul un
  test de bout en bout le prouve.

### Quatre critères pour choisir

Chaque niveau échange un peu de **vitesse** contre un peu de **confiance**.

- **Vitesse.** Sur la machine de rédaction, les tests de composant et d’intégration de cette
  compétence s’exécutent en moins de 2 secondes au total ; la suite Playwright met quelques
  secondes de plus, sans compter la construction de l’application et le démarrage du serveur.
  L’ordre de grandeur compte plus que les chiffres : un test de bout en bout lance un
  navigateur, charge une page, attend le réseau.
- **Confiance.** Un test de composant prouve qu’un composant se comporte bien **si** ses
  entrées sont celles que tu imagines. Un test de bout en bout prouve que l’ensemble fonctionne
  vraiment, CSS, construction et serveur compris.
- **Fragilité.** Plus un test traverse de pièces, plus il a de raisons d’échouer pour une cause
  sans rapport avec ce qu’il vérifie : port occupé, données laissées par un autre test, réseau
  lent. La leçon 4 est consacrée à ce problème.
- **Coût de diagnostic.** Quand un test de composant échoue, le coupable est dans un fichier.
  Quand un test de bout en bout échoue, il faut chercher : interface, API, données, navigateur ?

Une convention répandue (une **opinion** d’auteurs reconnus, pas une norme) recommande donc :
beaucoup de tests rapides sur les règles et les comportements, des tests d’intégration pour les
parcours qui traversent plusieurs composants, et **peu** de tests de bout en bout, réservés aux
parcours qui rapportent ou qui coûtent cher s’ils cassent : s’inscrire, payer, se connecter.
Certains la dessinent en pyramide, d’autres en « trophée » avec plus d’intégration au milieu.
Retiens l’idée commune : chaque scénario est vérifié **au niveau le plus bas qui donne
confiance**, et pas répété à tous les niveaux.

### Ce qu’on ne teste pas

Un test qui vérifie ce que l’utilisateur ne voit pas te ralentit sans te protéger.

- **Les détails d’implémentation** : le nom d’une variable d’état, le nombre de rendus, une
  classe CSS, la structure exacte des balises, l’appel d’une fonction interne. Si tu renommes
  `status` en `phase` sans rien changer à l’écran, aucun test ne doit casser. Testing Library
  le résume dans ses principes : plus tes tests ressemblent à la façon dont le logiciel est
  utilisé, plus ils te donnent confiance.
- **Les bibliothèques des autres** : tu ne testes pas que `useState` mémorise une valeur, ni
  qu’`Intl.DateTimeFormat` sait écrire « janvier », ni qu’Express renvoie du JSON. Leurs
  auteurs l’ont fait. Tu testes **ton usage** : la date affichée dans ta liste.
- **Le même scénario à trois niveaux** : si la règle « Complet » est prouvée par un test de
  composant, le test de bout en bout n’a pas à la revérifier atelier par atelier.

:::note[Un détail d’implémentation, concrètement]
« Le composant appelle `setStatus('error')` » est un détail. « La page affiche “Erreur : Panne
simulée” et un bouton “Réessayer” » est un comportement. Le premier test casse au premier
remaniement ; le second casse seulement si l’utilisateur est touché.
:::

## L’application fil rouge : « Ateliers du quartier »

Une association propose des ateliers. La page charge la liste depuis une API, affiche pour
chacun la date et les places restantes, et propose un formulaire d’inscription validé. Après
une inscription, un message de confirmation apparaît puis disparaît au bout de 5 secondes.

Les exemples de cette compétence ont été exécutés avec Node.js 24, Vite 8.4, React 19.3,
Express 5.3, Vitest 5.1, jsdom 31, @testing-library/react 16.3, @testing-library/dom 10.4,
@testing-library/user-event 14.6 et @testing-library/jest-dom 8.0.

### Créer le projet

```bash
npm create vite@latest ateliers -- --template react --no-interactive
cd ateliers
npm install
npm install express@5
npm install --save-dev vitest jsdom @testing-library/react @testing-library/dom @testing-library/user-event @testing-library/jest-dom
```

Supprime `src/App.css` et le dossier `src/assets`, qui ne servent plus. Dans `index.html`,
remplace `lang="en"` par `lang="fr"` et le titre par `Ateliers du quartier` : la langue de la
page compte pour les lecteurs d’écran, et la leçon 6 la vérifiera.

### L’API

Deux fichiers dans un dossier `server`. Le premier crée l’application Express ; le second la
démarre et sert aussi l’application construite, ce qui servira à Playwright.

```js
// server/app.js — API des ateliers, données en mémoire
import express from 'express';

const initialWorkshops = [
  { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 },
  { id: 2, title: 'Cuisine anti-gaspillage', date: '2027-01-23', seatsLeft: 0 },
  { id: 3, title: 'Initiation au compost', date: '2027-02-06', seatsLeft: 8 },
];

export function createApp({ allowReset = false } = {}) {
  const app = express();
  app.use(express.json());

  // Copie profonde : chaque démarrage (ou remise à zéro) repart des mêmes données.
  let workshops = structuredClone(initialWorkshops);
  let nextId = 1;

  app.get('/api/workshops', (req, res) => {
    res.json(workshops);
  });

  app.post('/api/registrations', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const workshop = workshops.find((w) => w.id === req.body?.workshopId);
    const fields = {};
    if (name.length < 2) fields.name = 'Le nom doit contenir au moins 2 caractères.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Adresse électronique invalide.';
    if (!workshop) fields.workshopId = 'Atelier inconnu.';
    if (Object.keys(fields).length > 0) {
      return res.status(400).json({ error: 'Données invalides', fields });
    }
    if (workshop.seatsLeft === 0) {
      return res.status(409).json({ error: 'Cet atelier est complet.' });
    }
    workshop.seatsLeft -= 1;
    res.status(201).json({ id: nextId++, workshopId: workshop.id, seatsLeft: workshop.seatsLeft });
  });

  // Route réservée aux tests de bout en bout : remet les données de départ.
  if (allowReset) {
    app.post('/api/test/reset', (req, res) => {
      workshops = structuredClone(initialWorkshops);
      nextId = 1;
      res.status(204).end();
    });
  }

  return app;
}
```

```js
// server/index.js — démarre l’API et sert l’application construite (dossier dist)
import express from 'express';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const app = createApp({ allowReset: process.env.E2E === '1' });
app.use(express.static('dist'));

app.listen(port, () => {
  console.log(`Serveur prêt sur http://localhost:${port}`);
});
```

La route `POST /api/test/reset` n’existe que si la variable d’environnement `E2E` vaut `1`.
Tu verras à la leçon 5 pourquoi les tests de bout en bout en ont besoin, et pourquoi elle ne
doit jamais être active en production.

### Le code de l’interface

`src/api.js` reprend le module de la compétence précédente : il teste `response.ok` et
transforme une réponse d’erreur en `ApiError`.

```js
// src/api.js — un seul endroit pour parler à l’API
export class ApiError extends Error {
  constructor(message, status, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch(path, {
    method,
    signal,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await response.json() : null;
  if (!response.ok) {
    const message = data?.error ?? `Réponse inattendue du serveur (${response.status}).`;
    throw new ApiError(message, response.status, data?.fields);
  }
  return data;
}

export function describeError(error) {
  if (error instanceof ApiError) return error.message;
  if (error.name === 'TypeError') return 'Le serveur est injoignable. Réessaie dans un instant.';
  return 'Une erreur inattendue est survenue.';
}
```

La liste, sans état : elle reçoit les ateliers et les affiche. La date est formatée en UTC,
pour une raison que la leçon 4 expliquera.

```jsx
// src/components/WorkshopList.jsx — la liste des ateliers
const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });

function WorkshopList({ workshops }) {
  return (
    <ul>
      {workshops.map((workshop) => (
        <li key={workshop.id}>
          <h3>{workshop.title}</h3>
          <p>{dateFormat.format(new Date(workshop.date))}</p>
          <p>
            {workshop.seatsLeft === 0
              ? 'Complet'
              : `${workshop.seatsLeft} place(s) restante(s)`}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default WorkshopList;
```

Le formulaire applique ce que tu as appris : un objet `values`, des erreurs **calculées** à
partir des valeurs après une tentative d’envoi, des messages reliés par `aria-describedby`, le
focus sur le premier champ invalide, une garde contre la double soumission et
`aria-disabled` pendant l’envoi.

```jsx
// src/components/RegistrationForm.jsx — formulaire d’inscription à un atelier
import { useState } from 'react';
import { apiRequest, describeError } from '../api.js';

const emptyValues = { name: '', email: '', workshopId: '' };

function validate(values) {
  const errors = {};
  if (values.name.trim().length < 2) errors.name = 'Indique un nom d’au moins 2 caractères.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Indique une adresse électronique valide, par exemple nom@example.fr.';
  }
  if (values.workshopId === '') errors.workshopId = 'Choisis un atelier.';
  return errors;
}

function RegistrationForm({ workshops, onRegistered }) {
  const [values, setValues] = useState(emptyValues);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const errors = submitted ? { ...serverErrors, ...validate(values) } : serverErrors;

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setServerErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;
    const form = event.currentTarget;
    setSubmitted(true);
    setFormError(null);
    const found = validate(values);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      form.elements.namedItem(firstInvalid).focus();
      return;
    }
    setIsSubmitting(true);
    try {
      const workshopId = Number(values.workshopId);
      const result = await apiRequest('/api/registrations', {
        method: 'POST',
        body: { name: values.name.trim(), email: values.email.trim(), workshopId },
      });
      setValues(emptyValues);
      setSubmitted(false);
      onRegistered(result);
    } catch (error) {
      if (error.fields && Object.keys(error.fields).length > 0) setServerErrors(error.fields);
      else setFormError(describeError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  function fieldProps(name) {
    return {
      id: name,
      name,
      value: values[name],
      onChange: handleChange,
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `${name}-error` : undefined,
    };
  }

  function errorFor(name) {
    return errors[name] ? <p id={`${name}-error`}>Erreur : {errors[name]}</p> : null;
  }

  return (
    <form noValidate onSubmit={handleSubmit}>
      <h2>S’inscrire</h2>
      <div>
        <label htmlFor="name">Nom</label>
        <input type="text" autoComplete="name" {...fieldProps('name')} />
        {errorFor('name')}
      </div>
      <div>
        <label htmlFor="email">Adresse électronique</label>
        <input type="email" autoComplete="email" {...fieldProps('email')} />
        {errorFor('email')}
      </div>
      <div>
        <label htmlFor="workshopId">Atelier</label>
        <select {...fieldProps('workshopId')}>
          <option value="">— Choisir —</option>
          {workshops.map((workshop) => (
            <option key={workshop.id} value={workshop.id} disabled={workshop.seatsLeft === 0}>
              {workshop.seatsLeft === 0 ? `${workshop.title} (complet)` : workshop.title}
            </option>
          ))}
        </select>
        {errorFor('workshopId')}
      </div>
      {formError && <p role="alert">Erreur : {formError}</p>}
      <button type="submit" aria-disabled={isSubmitting}>
        {isSubmitting ? 'Inscription…' : 'M’inscrire'}
      </button>
    </form>
  );
}

export default RegistrationForm;
```

Enfin `App` charge la liste (avec annulation dans le nettoyage), affiche l’erreur et le bouton
« Réessayer », met à jour les places à partir de la réponse du serveur et retire la
confirmation après 5 secondes.

```jsx
// src/App.jsx — charge les ateliers et affiche la liste et le formulaire
import { useEffect, useState } from 'react';
import { apiRequest, describeError } from './api.js';
import RegistrationForm from './components/RegistrationForm.jsx';
import WorkshopList from './components/WorkshopList.jsx';

function App() {
  const [workshops, setWorkshops] = useState([]);
  const [status, setStatus] = useState('loading'); // 'loading' | 'error' | 'success'
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/api/workshops', { signal: controller.signal })
      .then((data) => {
        setWorkshops(data);
        setStatus('success');
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setLoadError(error);
        setStatus('error');
      });
    return () => controller.abort();
  }, [attempt]);

  // Le message de confirmation disparaît au bout de 5 secondes.
  useEffect(() => {
    if (notice === null) return;
    const id = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  function handleRetry() {
    setStatus('loading');
    setAttempt((current) => current + 1);
  }

  function handleRegistered({ workshopId, seatsLeft }) {
    const workshop = workshops.find((w) => w.id === workshopId);
    setWorkshops((current) =>
      current.map((w) => (w.id === workshopId ? { ...w, seatsLeft } : w)),
    );
    setNotice(`Inscription enregistrée pour « ${workshop.title} ».`);
  }

  return (
    <main>
      <h1>Ateliers du quartier</h1>
      <p role="status">
        {status === 'loading' && 'Chargement des ateliers…'}
        {notice}
      </p>
      {status === 'error' && (
        <div>
          <p>Erreur : {describeError(loadError)}</p>
          <button type="button" onClick={handleRetry}>
            Réessayer
          </button>
        </div>
      )}
      {status === 'success' && (
        <>
          <section aria-labelledby="workshops-title">
            <h2 id="workshops-title">Ateliers à venir</h2>
            <WorkshopList workshops={workshops} />
          </section>
          <RegistrationForm workshops={workshops} onRegistered={handleRegistered} />
        </>
      )}
    </main>
  );
}

export default App;
```

Remplace `src/index.css` par une mise en forme minimale et lisible :

```css
/* src/index.css — une mise en forme minimale et lisible */
body {
  margin: 0 auto;
  max-width: 40rem;
  padding: 1rem;
  font-family: system-ui, sans-serif;
  line-height: 1.5;
  color: #1f2328;
  background: #ffffff;
}

label {
  display: block;
  font-weight: 600;
}

input,
select {
  font: inherit;
  margin-bottom: 0.5rem;
}

[aria-invalid='true'] {
  outline: 2px solid #b3261e;
}
```

### Configurer Vite, Vitest et les scripts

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
  },
});
```

Une seule nouveauté par rapport à la compétence précédente : `include` limite Vitest aux
fichiers `.test.js` et `.test.jsx` de `src`. Par défaut, Vitest ramasse aussi les fichiers
`.spec.js` de tout le projet, donc les tests Playwright de la leçon 5. Essai fait sans cette
ligne : Vitest tente d’exécuter `e2e/inscription.spec.js` et échoue avec
`Playwright Test did not expect test.beforeEach() to be called here.`

Dans `package.json`, complète les scripts :

```json
"scripts": {
  "dev": "vite",
  "build": "vite build",
  "lint": "oxlint",
  "preview": "vite preview",
  "api": "node server/index.js",
  "test": "vitest"
}
```

Pour développer : `npm run api` dans un terminal, `npm run dev` dans un second, puis
`http://localhost:5173/`. Le proxy de Vite relaie `/api` vers le port 3001.

### Le fichier de préparation et jest-dom

```js
// src/test/setup.js — exécuté avant chaque fichier de test
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup(); // démonte ce que render a affiché
  vi.unstubAllGlobals(); // rend le vrai fetch après chaque test
});
```

Tu connais `cleanup` et `vi.unstubAllGlobals`. La première ligne est nouvelle :
**@testing-library/jest-dom** ajoute à `expect` des *matchers* (fonctions de vérification)
faits pour le DOM. Ses versions 8 et suivantes visent Vitest 5 ; l’import
`@testing-library/jest-dom/vitest` les enregistre auprès de l’`expect` de Vitest.

| Avant (compétence précédente) | Avec jest-dom |
| --- | --- |
| `expect(screen.getByText('Complet')).toBeTruthy()` | `expect(screen.getByText('Complet')).toBeInTheDocument()` |
| `expect(input.value).toBe('')` | `expect(input).toHaveValue('')` |
| `expect(document.activeElement).toBe(input)` | `expect(input).toHaveFocus()` |
| `expect(input.getAttribute('aria-invalid')).toBe('true')` | `expect(input).toBeInvalid()` |
| `expect(button.getAttribute('aria-disabled')).toBe('true')` | `expect(button).toHaveAttribute('aria-disabled', 'true')` |

Autres matchers utiles : `toHaveTextContent`, `toHaveAccessibleName`,
`toHaveAccessibleDescription`, `toHaveRole`, `toBeDisabled`, `toBeVisible`. Leur intérêt n’est
pas seulement la lisibilité : le message d’échec décrit le DOM. Par exemple, pour un champ qui
n’a pas le focus :

```text
Error: expect(element).toHaveFocus()
Expected element with focus:
  <input
  aria-label="Nom"
/>
Received element with focus:
  <body>
  …
```

## Premier test de composant : la liste

```jsx
// src/components/WorkshopList.test.jsx — un composant seul, sans réseau
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import WorkshopList from './WorkshopList.jsx';

const workshops = [
  { id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 },
  { id: 2, title: 'Cuisine anti-gaspillage', date: '2027-01-23', seatsLeft: 0 },
];

it('affiche chaque atelier avec sa date et ses places', () => {
  render(<WorkshopList workshops={workshops} />);

  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(screen.getByRole('heading', { name: 'Réparer son vélo' })).toBeInTheDocument();
  expect(screen.getByText('16 janvier 2027')).toBeInTheDocument();
  expect(screen.getByText('3 place(s) restante(s)')).toBeInTheDocument();
  expect(screen.getByText('Complet')).toBeInTheDocument();
});
```

Pas de réseau, pas d’`await` : `WorkshopList` reçoit ses données en props et les affiche
immédiatement. `getAllByRole('listitem')` renvoie **tous** les éléments de liste ; `toHaveLength`
vérifie qu’il y en a deux. Le test lit ce que voit l’utilisateur : un titre, une date en
français, un nombre de places.

## Premier test d’intégration : l’inscription

Ici, `App`, `WorkshopList`, `RegistrationForm` et `api.js` travaillent ensemble. Seul le réseau
est simulé, avec la technique de la compétence précédente : `vi.stubGlobal` et des réponses
enchaînées. La leçon 3 la remplacera par un outil plus solide.

```jsx
// src/App.test.jsx — test d’intégration : App, ses composants enfants et un fetch simulé
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import App from './App.jsx';

function jsonResponse(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

it('inscrit une personne et met à jour les places', async () => {
  const user = userEvent.setup();
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      jsonResponse(200, [{ id: 1, title: 'Réparer son vélo', date: '2027-01-16', seatsLeft: 3 }]),
    )
    .mockResolvedValueOnce(jsonResponse(201, { id: 9, workshopId: 1, seatsLeft: 2 }));
  vi.stubGlobal('fetch', fetchMock);
  render(<App />);

  await user.type(await screen.findByRole('textbox', { name: 'Nom' }), 'Awa Diallo');
  await user.type(screen.getByRole('textbox', { name: 'Adresse électronique' }), 'awa@example.fr');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Atelier' }), 'Réparer son vélo');
  await user.click(screen.getByRole('button', { name: 'M’inscrire' }));

  expect(
    await screen.findByText('Inscription enregistrée pour « Réparer son vélo ».'),
  ).toBeInTheDocument();
  const item = screen.getByRole('listitem');
  expect(within(item).getByText('2 place(s) restante(s)')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
```

```bash
npx vitest run --reporter=verbose
```

```text
 RUN  v5.1.2 /chemin/vers/ateliers

 ✓ src/components/WorkshopList.test.jsx > affiche chaque atelier avec sa date et ses places 77ms
 ✓ src/App.test.jsx > inscrit une personne et met à jour les places 244ms

 Test Files  2 passed (2)
      Tests  2 passed (2)
```

(suivi de l’heure et des durées, qui varient d’une machine à l’autre). Remarque que ce test
d’intégration vérifie un comportement qu’aucun test de composant ne peut prouver : la réponse
du formulaire remonte jusqu’à `App`, qui met la liste à jour. `findByRole('textbox', …)`
attend la fin du chargement, puisque le formulaire n’existe qu’après.

Vérification faite : en remplaçant dans `handleRegistered` la mise à jour
`{ ...w, seatsLeft }` par `w`, ce test échoue sur `2 place(s) restante(s)`, alors que le test de
la liste reste vert. Chaque niveau protège ce qu’il est seul à voir.

## Pièges courants

1. **Tout tester de bout en bout.** La suite devient lente, fragile, et chaque échec demande une
   enquête. Garde le bout en bout pour quelques parcours essentiels.
2. **Tout tester composant par composant, avec des doublures partout.** Chaque pièce est verte,
   l’ensemble ne fonctionne pas : un parent qui passe une prop mal nommée ne se voit qu’en
   intégration.
3. **Vérifier l’implémentation.** `container.querySelector('li > p:nth-child(3)')`, une classe
   CSS ou l’état interne cassent au premier remaniement, sans bug réel.
4. **Tester la bibliothèque.** Un test qui vérifie que `Intl` formate une date ne protège que
   le code de quelqu’un d’autre.
5. **Oublier `include`** quand les deux outils cohabitent : Vitest exécute les fichiers
   Playwright et échoue.
6. **Oublier l’import de jest-dom** dans le fichier de préparation : `toBeInTheDocument` n’existe
   pas, et le test échoue avec `Error: Invalid Chai property: toBeInTheDocument`.

## Exercices

### Exercice 1 — À quel niveau ?

Pour chaque scénario, choisis le niveau (composant, intégration, bout en bout) et justifie en
une phrase. Indique aussi ceux qui ne méritent **aucun** test.

1. Le formulaire vide affiche « Erreur : Choisis un atelier. » sous la liste déroulante.
2. Après un clic sur « Réessayer », la liste s’affiche si le serveur répond enfin.
3. La page construite par `npm run build`, servie par Express, permet de s’inscrire.
4. `Intl.DateTimeFormat` affiche « 6 février 2027 » pour `2027-02-06`.
5. Une option « (complet) » est désactivée dans la liste déroulante.
6. Le composant `RegistrationForm` contient bien une variable d’état `isSubmitting`.

:::solution
1. **Composant** : `RegistrationForm` seul suffit, avec une liste d’ateliers en props. Aucun
   réseau n’intervient, puisque la validation bloque l’envoi.
2. **Intégration** : `App` charge, échoue, le bouton relance l’effet, la liste apparaît. On
   simule deux réponses du réseau.
3. **Bout en bout** : seule la vraie construction servie par le vrai serveur le prouve (chemins
   des fichiers construits, JSON réel, proxy absent en production).
4. **Aucun test** : c’est le travail d’`Intl`. Le test de la liste vérifie déjà que **ta**
   liste affiche la date attendue, ce qui suffit.
5. **Composant** : `RegistrationForm` avec un atelier à 0 place ; on vérifie que l’option
   est désactivée et qu’on ne peut pas la choisir (leçon 2).
6. **Aucun test** : c’est un détail d’implémentation. On teste ce qu’il produit : le bouton
   annonce « Inscription… » et un double clic n’envoie qu’une requête (leçon 3).
:::

### Exercice 2 — Réécrire un test d’implémentation

Ce test passe, mais il dépend de la structure du HTML. Explique ce qui le rend fragile, montre
une modification **sans effet pour l’utilisateur** qui le casse, puis réécris-le.

```jsx
it('affiche les places', () => {
  const { container } = render(<WorkshopList workshops={workshops} />);
  const third = container.querySelectorAll('li')[0].querySelector('p:nth-child(3)');
  expect(third.textContent).toBe('3 place(s) restante(s)');
});
```

:::solution
Le test suppose que les places sont dans le **troisième enfant** du premier `li`. Il suffit
d’ajouter un paragraphe de description sous le titre, ou d’entourer la date d’un `div`, pour
qu’il échoue ou lise le mauvais texte, alors que l’utilisateur voit toujours « 3 place(s)
restante(s) ».

Réécriture, par ce que perçoit l’utilisateur et en restant dans la bonne ligne :

```jsx
import { render, screen, within } from '@testing-library/react';

it('affiche les places restantes de chaque atelier', () => {
  render(<WorkshopList workshops={workshops} />);

  const bike = screen.getByRole('heading', { name: 'Réparer son vélo' }).closest('li');
  expect(within(bike).getByText('3 place(s) restante(s)')).toBeInTheDocument();
  const kitchen = screen.getByRole('heading', { name: 'Cuisine anti-gaspillage' }).closest('li');
  expect(within(kitchen).getByText('Complet')).toBeInTheDocument();
});
```

- On part du **titre**, visible et stable, puis `closest('li')` remonte à sa ligne.
- `within(ligne)` limite la recherche à cette ligne : on vérifie que « Complet » appartient
  bien à la cuisine, pas seulement qu’il existe quelque part.
- Ce test reste vert si l’on ajoute un paragraphe ou un `div`, et il échoue si le nombre de
  places affiché change : c’est exactement ce qu’on veut protéger.
:::

### Exercice 3 — Voir échouer

Dans `WorkshopList.jsx`, remplace la condition `workshop.seatsLeft === 0` par
`workshop.seatsLeft < 0`. Lance les tests. Lequel échoue, avec quel message ? Remets le code.

:::solution
`src/components/WorkshopList.test.jsx` échoue : la cuisine (0 place) affiche désormais
« 0 place(s) restante(s) », donc `getByText('Complet')` ne trouve rien. Le message commence
par `TestingLibraryElementError: Unable to find an element with the text: Complet.` et se
termine par le DOM de la liste. Le test d’intégration, lui, ne contient pas d’atelier complet et reste vert : c’est
normal, ce scénario est confié au test de composant. Remets `=== 0` et relance : tout redevient
vert.
:::

## Récapitulatif

- **Composant** : rapide, précis, mais il suppose des entrées correctes. **Intégration** :
  plusieurs composants et le code d’API, réseau simulé ; c’est là que se vérifient la plupart
  des parcours. **Bout en bout** : vrai navigateur, vraie construction, vrai serveur ; le plus
  convaincant, le plus lent et le plus fragile.
- Chaque scénario se teste au **niveau le plus bas qui donne confiance**, une seule fois.
- On ne teste ni les détails d’implémentation (état, classes, structure), ni les
  bibliothèques des autres.
- Le projet `ateliers` : API Express dans `server/`, interface React dans `src/`, Vitest
  limité à `src/**/*.test.{js,jsx}` par `include`.
- `@testing-library/jest-dom/vitest` ajoute des matchers lisibles (`toBeInTheDocument`,
  `toHaveValue`, `toHaveFocus`, `toBeInvalid`, `toHaveAccessibleDescription`…) aux messages
  d’échec explicites.
