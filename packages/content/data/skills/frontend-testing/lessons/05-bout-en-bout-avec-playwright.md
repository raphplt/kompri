---
title: Tester de bout en bout avec Playwright
summary: Installer et configurer Playwright pour démarrer l’application et son API, écrire des parcours avec des localisateurs par rôle et des assertions qui attendent, isoler les tests, forcer une réponse avec page.route, déboguer avec les traces et le mode UI, et préparer l’intégration continue.
durationMinutes: 80
sources:
  - title: Playwright — Installation
    url: https://playwright.dev/docs/intro
  - title: Playwright — Locators
    url: https://playwright.dev/docs/locators
  - title: Playwright — Assertions
    url: https://playwright.dev/docs/test-assertions
  - title: Playwright — Web server
    url: https://playwright.dev/docs/test-webserver
---

Les tests des leçons 2 à 4 rendent les composants dans jsdom, un DOM simulé dans Node.js,
avec une API simulée par MSW. Ils sont rapides et précis, mais ils ne voient pas tout : pas de
mise en page ni de CSS réel, pas de vrai `fetch` vers le vrai serveur, pas de construction
(*build*) de l’application, pas de navigateur. Un test **de bout en bout** (*end-to-end*, ou
e2e) lève ces doutes : il construit l’application, démarre le serveur, ouvre un vrai
navigateur et joue un parcours comme le ferait une personne.

Il coûte plus cher : quelques centaines de millisecondes par test au lieu de quelques
dizaines, un serveur à démarrer, un état à remettre à zéro. On en écrit donc **peu**, pour les
parcours qui comptent (s’inscrire, gérer une panne), et on laisse les variantes aux tests
d’intégration. Cette leçon utilise **Playwright** et son lanceur de tests, `@playwright/test`
(version 1.65 au moment de la rédaction).

## Installer Playwright

### Avec l’assistant

```bash
npm init playwright@latest
```

L’assistant pose quelques questions : TypeScript ou JavaScript, le dossier des tests (réponds
`e2e`), l’ajout d’un *workflow* GitHub Actions, l’installation des navigateurs et, sous Linux,
celle des dépendances système (qui demande les droits administrateur). Il crée ensuite un
`playwright.config.js` commenté et un exemple de test. C’est la voie la plus simple pour un
nouveau projet ; tu remplaceras sa configuration par celle de la section suivante.

### À la main

Dans le projet « Ateliers du quartier », deux commandes suffisent :

```bash
npm install --save-dev @playwright/test
npx playwright install --with-deps chromium
```

La première ajoute le lanceur de tests. La seconde télécharge le navigateur Chromium adapté à
cette version de Playwright ; `--with-deps` installe aussi, sous Linux, les bibliothèques
système dont il a besoin. Chaque version de Playwright attend **ses** versions de navigateurs :
après une mise à jour de `@playwright/test`, relance `npx playwright install`. Sans
navigateur installé, le premier test échoue avec un message qui te demande justement de lancer
cette commande. Tu peux installer aussi `firefox` et `webkit` ; ce cours se limite à Chromium.

Ajoute un script et complète le `.gitignore`, car Playwright écrit des résultats que tu ne
dois pas committer :

```json
{
  "scripts": {
    "test": "vitest",
    "test:e2e": "playwright test"
  }
}
```

```text
# .gitignore — à ajouter
test-results/
playwright-report/
```

Rappel de la leçon 1 : l’option `include` de Vitest limite ses tests à `src/**/*.test.{js,jsx}`.
Sans elle, Vitest ramasserait aussi les fichiers `e2e/*.spec.js` de Playwright et échouerait.

## Configurer : construire, démarrer, tester

```js
// playwright.config.js — configuration des tests de bout en bout
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1, // un seul serveur en mémoire : les tests ne doivent pas se croiser
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && node server/index.js',
    url: 'http://localhost:3100',
    env: { PORT: '3100', E2E: '1' },
    reuseExistingServer: !process.env.CI,
  },
});
```

| Option | Rôle |
| --- | --- |
| `testDir` | dossier des tests (`*.spec.js`) |
| `webServer.command` | construit l’application (`dist/`) puis démarre l’API Express, qui sert aussi `dist/` |
| `webServer.url` | Playwright attend que cette adresse réponde avant de lancer les tests, et arrête le serveur à la fin |
| `webServer.env` | un port dédié aux tests (3100) et `E2E=1`, qui active la route de remise à zéro (leçon 1) |
| `reuseExistingServer` | en local, réutilise un serveur déjà lancé sur ce port ; en intégration continue, en démarre toujours un neuf |
| `use.baseURL` | permet d’écrire `page.goto('/')` |
| `projects` | les navigateurs à utiliser ; `devices['Desktop Chrome']` fixe la taille de fenêtre et l’agent utilisateur |
| `workers` | nombre de tests en parallèle (voir « Isoler les tests ») |
| `forbidOnly`, `retries` | réglages pour l’intégration continue (fin de leçon) |
| `trace` | enregistre une trace quand un test est relancé |

Le serveur testé sert l’application **construite**, pas le serveur de développement de Vite :
tu testes ce qui sera déployé.

## Un premier parcours

```js
// e2e/inscription.spec.js — le parcours d'inscription dans un vrai navigateur
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ request }) => {
  // Chaque test repart des données de départ.
  await request.post('/api/test/reset');
});

test('une personne s’inscrit à un atelier', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Ateliers du quartier' })).toBeVisible();
  const bike = page.getByRole('listitem').filter({ hasText: 'Réparer son vélo' });
  await expect(bike).toContainText('3 place(s) restante(s)');

  await page.getByRole('textbox', { name: 'Nom' }).fill('Awa Diallo');
  await page.getByRole('textbox', { name: 'Adresse électronique' }).fill('awa@example.fr');
  await page.getByRole('combobox', { name: 'Atelier' }).selectOption('Réparer son vélo');
  await page.getByRole('button', { name: 'M’inscrire' }).click();

  await expect(page.getByRole('status')).toHaveText('Inscription enregistrée pour « Réparer son vélo ».');
  await expect(bike).toContainText('2 place(s) restante(s)');
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('');
});

test('le formulaire vide signale ses erreurs', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'M’inscrire' }).click();

  const name = page.getByRole('textbox', { name: 'Nom' });
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Erreur : Indique un nom d’au moins 2 caractères.');
});
```

```bash
npm run test:e2e
```

Avec le fichier `e2e/erreurs.spec.js` présenté plus bas :

```text
Running 5 tests using 1 worker

  ✓  1 [chromium] › e2e/erreurs.spec.js:4:1 › affiche une erreur puis réessaie (412ms)
  ✓  2 [chromium] › e2e/erreurs.spec.js:23:1 › signale un atelier devenu complet (291ms)
  ✓  3 [chromium] › e2e/erreurs.spec.js:36:1 › serveur injoignable (185ms)
  ✓  4 [chromium] › e2e/inscription.spec.js:9:1 › une personne s’inscrit à un atelier (353ms)
  ✓  5 [chromium] › e2e/inscription.spec.js:26:1 › le formulaire vide signale ses erreurs (244ms)

  5 passed (3.4s)
```

Chaque test reçoit des **fixtures**, des objets préparés par Playwright et passés en
argument : `page` (un onglet neuf), `request` (un client HTTP qui utilise `baseURL`),
`context`, `browser`. Tu ne crées ni ne fermes rien toi-même.

### Les localisateurs

`page.getByRole('button', { name: 'M’inscrire' })` ressemble à `screen.getByRole` de Testing
Library, et suit la même logique : chercher comme l’utilisateur, par rôle et nom accessible.
La différence est importante : un **localisateur** (*locator*) ne cherche rien tout de suite.
C’est une description, résolue à chaque utilisation. `bike`, défini avant l’inscription, est
relu après : il voit les nouvelles places.

| Localisateur | Usage |
| --- | --- |
| `getByRole(rôle, { name })` | le choix par défaut |
| `getByLabel('Nom')` | un champ par son étiquette |
| `getByText('Complet')` | un texte non interactif |
| `.filter({ hasText })` | restreindre une liste, ici l’élément qui contient « Réparer son vélo » |
| `.getByRole(…)` sur un localisateur | chercher à l’intérieur, comme `within` |
| `locator('css')` | dernier recours, comme `ByTestId` |

Si un localisateur correspond à plusieurs éléments au moment d’une action, Playwright refuse
d’agir (*strict mode violation*) au lieu de choisir le premier : affine le localisateur
plutôt que d’ajouter `.first()`.

### L’attente automatique

Avant un `click` ou un `fill`, Playwright attend que l’élément soit présent, visible, stable
(pas en pleine animation), activé et capable de recevoir l’événement. Tu n’écris donc
**jamais** de pause avant une action. C’est l’équivalent, intégré, des `findBy` de Testing
Library.

### Les assertions web-first

`await expect(localisateur).toHaveText(…)` est une assertion **web-first** : elle réessaie
jusqu’à ce que la condition soit vraie, 5 secondes au plus par défaut. La version naïve lit
une valeur une fois et la compare. Pour voir la différence, ce test ralentit l’inscription de
300 ms avec `page.route` (expliqué plus bas) :

```js
// e2e/web-first.spec.js
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, request }) => {
  await request.post('/api/test/reset');
  // Ralentit l'inscription de 300 ms pour rendre le problème visible.
  await page.route('**/api/registrations', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Nom' }).fill('Awa Diallo');
  await page.getByRole('textbox', { name: 'Adresse électronique' }).fill('awa@example.fr');
  await page.getByRole('combobox', { name: 'Atelier' }).selectOption('Réparer son vélo');
  await page.getByRole('button', { name: 'M’inscrire' }).click();
});

test('lit le texte une seule fois', async ({ page }) => {
  expect(await page.getByRole('status').textContent()).toBe(
    'Inscription enregistrée pour « Réparer son vélo ».',
  );
});

test('assertion web-first', async ({ page }) => {
  await expect(page.getByRole('status')).toHaveText(
    'Inscription enregistrée pour « Réparer son vélo ».',
  );
});
```

```text
  ✘  1 [chromium] › e2e/web-first.spec.js:18:1 › lit le texte une seule fois (323ms)
  ✓  2 [chromium] › e2e/web-first.spec.js:24:1 › assertion web-first (1.2s)

  1) [chromium] › e2e/web-first.spec.js:18:1 › lit le texte une seule fois ──────────────────────

    Error: expect(received).toBe(expected) // Object.is equality

    Expected: "Inscription enregistrée pour « Réparer son vélo »."
    Received: ""
```

Le premier test lit la zone de statut avant la réponse. Sans ralentissement, il passerait
souvent : c’est exactement un test instable de la leçon 4. Les assertions web-first les plus
utiles : `toBeVisible`, `toHaveText`, `toContainText`, `toHaveValue`, `toHaveAttribute`,
`toBeFocused`, `toBeEnabled`, `toHaveCount`, `toHaveAccessibleName`,
`toHaveAccessibleDescription`, `toHaveURL`. Règle simple : `expect` reçoit un
**localisateur**, pas une valeur extraite avec `await`.

### Lire un échec

Remplace « 3 place(s) » par « 4 place(s) » dans le premier test :

```text
  ✘  1 [chromium] › e2e/inscription.spec.js:9:1 › une personne s’inscrit à un atelier (5.2s)

    Error: expect(locator).toContainText(expected) failed

    Locator: getByRole('listitem').filter({ hasText: 'Réparer son vélo' })
    Expected substring: "4 place(s) restante(s)"
    Received string:    "Réparer son vélo16 janvier 20273 place(s) restante(s)"
    Timeout: 5000ms

    Call log:
      - Expect "toContainText" getByRole('listitem').filter({ hasText: 'Réparer son vélo' }) with timeout 5000ms
      - waiting for getByRole('listitem').filter({ hasText: 'Réparer son vélo' })
        14 × locator resolved to <li>…</li>
           - unexpected value "Réparer son vélo16 janvier 20273 place(s) restante(s)"
```

Le test a duré 5,2 s : l’assertion a réessayé jusqu’au délai maximal (le *call log* montre
quatorze lectures). Le texte reçu concatène les paragraphes de l’élément de liste, sans
espace. Playwright écrit aussi `test-results/…/error-context.md`, qui contient la structure
accessible de la page au moment de l’échec :

```yaml
- listitem:
  - heading "Réparer son vélo" [level=3]
  - paragraph: 16 janvier 2027
  - paragraph: 3 place(s) restante(s)
```

### Le `await` oublié

```js
// e2e/oubli.spec.js
import { expect, test } from '@playwright/test';

test('await oublié', async ({ page }) => {
  await page.goto('/');
  expect(page.getByRole('heading', { name: 'Atelier introuvable' })).toBeVisible();
});
```

```text
    Error: expect(locator).toBeVisible() failed

    Locator: getByRole('heading', { name: 'Atelier introuvable' })
    Expected: visible
    Error: Test ended.
```

Une assertion web-first renvoie une promesse. Sans `await`, la fonction de test se termine
pendant que l’assertion attend encore ; Playwright le détecte ici (`Test ended.`). Ne compte
pas dessus : si l’élément apparaît par hasard à temps, l’erreur passe inaperçue, et si
d’autres étapes suivent, l’échec arrive au mauvais endroit. Chaque `expect(localisateur)` et
chaque action commencent par `await`.

## Isoler les tests

### Un navigateur vierge par test

Playwright crée pour chaque test un **contexte de navigation** (*browser context*) neuf :
l’équivalent d’un profil de navigateur vide, sans cookies ni stockage local. C’est rapide (un
seul navigateur, plusieurs contextes) et cela empêche les tests de se contaminer côté client :

```js
// e2e/isolation.spec.js
import { expect, test } from '@playwright/test';

test('écrit dans le stockage local', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('draftName', 'Awa'));
  expect(await page.evaluate(() => localStorage.getItem('draftName'))).toBe('Awa');
});

test('repart d’un navigateur vierge', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => localStorage.getItem('draftName'))).toBeNull();
});
```

```text
  ✓  1 [chromium] › e2e/isolation.spec.js:4:1 › écrit dans le stockage local (192ms)
  ✓  2 [chromium] › e2e/isolation.spec.js:10:1 › repart d’un navigateur vierge (157ms)
```

`page.evaluate` exécute une fonction **dans la page** ; ici, `expect` reçoit une valeur, pas un
localisateur, ce qui est normal pour lire le stockage.

### Le serveur, lui, est partagé

Le contexte isole le navigateur, pas le serveur. L’API garde ses données en mémoire : une
inscription faite dans un test est visible dans le suivant. Retire le `beforeEach` de
`inscription.spec.js` et lance chaque test deux fois :

```bash
npx playwright test e2e/inscription.spec.js --repeat-each 2
```

```text
  ✓  1 [chromium] › e2e/inscription.spec.js:5:1 › une personne s’inscrit à un atelier (330ms)
  ✓  2 [chromium] › e2e/inscription.spec.js:22:1 › le formulaire vide signale ses erreurs (243ms)
  ✘  3 [chromium] › e2e/inscription.spec.js:5:1 › une personne s’inscrit à un atelier (5.2s)
  ✓  4 [chromium] › e2e/inscription.spec.js:22:1 › le formulaire vide signale ses erreurs (279ms)

    Expected substring: "3 place(s) restante(s)"
    Received string:    "Réparer son vélo16 janvier 20272 place(s) restante(s)"
```

La première exécution a consommé une place. C’est la dépendance d’ordre de la leçon 4, côté
serveur. `request.post('/api/test/reset')` dans `beforeEach` remet les données de départ ; la
route n’existe que si `E2E=1`, donc jamais en production.

`workers: 1` découle du même constat : Playwright lance par défaut plusieurs tests **en
parallèle**. Avec un seul serveur en mémoire, un test pourrait remettre les données à zéro au
milieu de l’inscription d’un autre. Pour une petite suite, l’exécution en série est le choix
simple. Une suite plus grosse donnerait à chaque *worker* ses propres données (une base par
*worker*, ou des données créées par chaque test et jamais partagées) ; ce n’est pas
nécessaire ici.

## Forcer une réponse avec `page.route`

Certains états sont difficiles à obtenir avec le vrai serveur : une panne, un atelier qui se
remplit pendant qu’on remplit le formulaire, un réseau coupé. `page.route` intercepte les
requêtes **du navigateur** qui correspondent à un motif :

```js
// e2e/erreurs.spec.js — simuler les réponses de l'API avec page.route
import { expect, test } from '@playwright/test';

test('affiche une erreur puis réessaie', async ({ page }) => {
  let calls = 0;
  await page.route('**/api/workshops', async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({ status: 500, json: { error: 'Panne simulée' } });
    } else {
      await route.continue(); // la deuxième requête atteint le vrai serveur
    }
  });

  await page.goto('/');
  await expect(page.getByText('Erreur : Panne simulée')).toBeVisible();

  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('heading', { name: 'Réparer son vélo' })).toBeVisible();
  expect(calls).toBe(2);
});

test('signale un atelier devenu complet', async ({ page }) => {
  await page.route('**/api/registrations', (route) =>
    route.fulfill({ status: 409, json: { error: 'Cet atelier est complet.' } }),
  );
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Nom' }).fill('Awa Diallo');
  await page.getByRole('textbox', { name: 'Adresse électronique' }).fill('awa@example.fr');
  await page.getByRole('combobox', { name: 'Atelier' }).selectOption('Réparer son vélo');
  await page.getByRole('button', { name: 'M’inscrire' }).click();

  await expect(page.getByRole('alert')).toHaveText('Erreur : Cet atelier est complet.');
});

test('serveur injoignable', async ({ page }) => {
  await page.route('**/api/workshops', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByText('Erreur : Le serveur est injoignable. Réessaie dans un instant.')).toBeVisible();
});
```

| Méthode | Effet |
| --- | --- |
| `route.fulfill({ status, json })` | répond à la place du serveur, avec un corps JSON |
| `route.continue()` | laisse passer la requête vers le vrai serveur |
| `route.abort()` | coupe la requête : `fetch` rejette, comme sans réseau |

Le motif `**/api/workshops` accepte n’importe quelle origine devant le chemin. La route est
posée **avant** `page.goto`, sinon la première requête partirait sans être interceptée. Le
compteur `calls` vérifie au passage que « Réessayer » déclenche bien une seconde requête.

Ne transforme pas tes tests de bout en bout en tests d’intégration déguisés : si chaque test
simule toutes les réponses, tu as perdu ce qui faisait leur valeur, le vrai serveur. Réserve
`page.route` aux états impossibles ou coûteux à produire autrement ; les variantes fines
restent dans Vitest avec MSW.

## Déboguer

| Commande | Usage |
| --- | --- |
| `npx playwright test --headed` | voir le navigateur pendant le test |
| `npx playwright test --debug` | pas à pas avec l’inspecteur de Playwright |
| `npx playwright test --ui` | mode UI : liste des tests, relance, chronologie de chaque étape, surveillance des fichiers |
| `npx playwright test --trace on` | enregistrer une trace pour chaque test |
| `npx playwright show-trace <fichier.zip>` | ouvrir une trace |
| `npx playwright test --last-failed` | relancer seulement les tests en échec au dernier passage |
| `npx playwright test -g "inscrit"` | filtrer par titre |
| `npx playwright test --reporter=html` puis `npx playwright show-report` | rapport HTML navigable |

Une **trace** enregistre chaque action, l’état du DOM avant et après, les requêtes réseau et la
console. Après `npx playwright test e2e/inscription.spec.js --trace on`, le dossier
`test-results` contient :

```text
test-results/inscription-le-formulaire-vide-signale-ses-erreurs-chromium/trace.zip
test-results/inscription-une-personne-s’inscrit-à-un-atelier-chromium/trace.zip
```

`npx playwright show-trace` suivi d’un de ces chemins ouvre une visionneuse : tu cliques sur
une étape et tu vois la page à cet instant. C’est l’outil pour comprendre un échec survenu sur
une machine distante, où tu ne peux pas regarder l’écran ; d’où le réglage
`trace: 'on-first-retry'` de la configuration, qui enregistre une trace quand un test échoue
puis est relancé.

## En intégration continue

L’intégration continue (*CI*) exécute les tests à chaque envoi de code sur une machine neuve.
Pour Playwright, les étapes sont toujours les mêmes, quel que soit le service :

```bash
npm ci
npx playwright install --with-deps chromium
npx playwright test
```

L’assistant `npm init playwright@latest` sait générer ce *workflow* pour GitHub Actions. La
plupart des services définissent la variable d’environnement `CI`, que la configuration
utilise :

- `forbidOnly: !!process.env.CI` fait échouer la suite si un `test.only` a été oublié, ce qui
  sinon désactiverait silencieusement tous les autres tests ;
- `reuseExistingServer: !process.env.CI` démarre toujours un serveur neuf ;
- `retries: process.env.CI ? 2 : 0` relance un test en échec, avec une trace grâce à
  `on-first-retry`.

Ces relances ne contredisent pas la leçon 4 à condition de les lire : un test « flaky » dans le
rapport est un bug à corriger, et la trace enregistrée sert justement à trouver sa cause.
Conserve `playwright-report/` et `test-results/` comme artefacts de la CI pour pouvoir les
télécharger.

## Pièges courants

1. **`expect(await localisateur.textContent()).toBe(…)`** : lecture unique, test instable.
   Écris `await expect(localisateur).toHaveText(…)`.
2. **Un `await` oublié** devant une action ou une assertion.
3. **`page.waitForTimeout(1000)`** pour « laisser charger » : les actions et les assertions
   attendent déjà. Cette méthode ne sert qu’au débogage.
4. **Des sélecteurs CSS** (`#name`, `ul > li:nth-child(1)`) : ils cassent au premier
   changement de structure et ignorent l’accessibilité.
5. **Oublier de remettre le serveur à zéro**, ou paralléliser des tests qui partagent ses
   données.
6. **Poser `page.route` après `page.goto`** : les premières requêtes ne sont pas interceptées.
7. **Tester avec le serveur de développement** au lieu de l’application construite.
8. **Committer `test-results/` et `playwright-report/`.**

## Exercices

### Exercice 1 — Une inscription au clavier

Écris un test qui s’inscrit à « Réparer son vélo » **uniquement au clavier** : `Tab` pour
avancer, frappe des caractères, flèche vers le bas dans la liste, `Entrée` pour envoyer.
Vérifie à chaque étape quel élément a le focus. Utilise `page.keyboard.press` et
`page.keyboard.type`.

:::solution
```js
// e2e/clavier.spec.js
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ request }) => {
  await request.post('/api/test/reset');
});

test('inscription entièrement au clavier', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Ateliers à venir' })).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: 'Nom' })).toBeFocused();
  await page.keyboard.type('Awa Diallo');
  await page.keyboard.press('Tab');
  await page.keyboard.type('awa@example.fr');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'Atelier' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'M’inscrire' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('status')).toHaveText('Inscription enregistrée pour « Réparer son vélo ».');
});
```

```text
  ✓  1 [chromium] › e2e/clavier.spec.js:8:1 › inscription entièrement au clavier (361ms)
```

- Le premier `Tab` atteint le champ « Nom » : aucun élément focalisable ne le précède. On
  attend d’abord le titre « Ateliers à venir », sinon le formulaire ne serait pas encore là.
- Dans la liste, la flèche vers le bas passe de « — Choisir — » (option vide) au
  premier atelier, « Réparer son vélo ». Ce comportement des flèches sur une liste fermée
  dépend du système : ce test a été vérifié sous Linux ; sous macOS, les flèches ouvrent
  normalement la liste au lieu de changer l’option, et cette étape peut demander une
  adaptation.
- Les `toBeFocused` documentent l’ordre de tabulation : si quelqu’un ajoute un lien ou un
  bouton entre deux champs, le test le signale. C’est une vérification que l’outil
  d’accessibilité de la leçon 6 ne fait pas.
:::

### Exercice 2 — Une erreur de champ venue du serveur

Le serveur peut répondre `400` avec
`{ error: 'Données invalides', fields: { email: 'Adresse électronique invalide.' } }`.
Écris un test de bout en bout qui force cette réponse et vérifie que le champ « Adresse
électronique » est marqué invalide et décrit par le message du serveur.

:::solution
```js
// e2e/erreur-champ.spec.js
import { expect, test } from '@playwright/test';

test('erreur de champ renvoyée par le serveur', async ({ page }) => {
  await page.route('**/api/registrations', (route) =>
    route.fulfill({
      status: 400,
      json: { error: 'Données invalides', fields: { email: 'Adresse électronique invalide.' } },
    }),
  );
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Nom' }).fill('Awa Diallo');
  await page.getByRole('textbox', { name: 'Adresse électronique' }).fill('awa@example.fr');
  await page.getByRole('combobox', { name: 'Atelier' }).selectOption('Réparer son vélo');
  await page.getByRole('button', { name: 'M’inscrire' }).click();

  const email = page.getByRole('textbox', { name: 'Adresse électronique' });
  await expect(email).toHaveAccessibleDescription('Erreur : Adresse électronique invalide.');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
});
```

Le vrai serveur ne renverrait jamais cette erreur pour `awa@example.fr` : c’est un cas où
`page.route` est justifié (le comportement du serveur pour un vrai mauvais courriel est testé
côté API). Pas besoin de remise à zéro : la requête d’inscription n’atteint jamais le serveur.
`selectOption` accepte le texte visible de l’option ; `toHaveAccessibleDescription` vérifie
le lien `aria-describedby`, ce qu’un lecteur d’écran annoncera.
:::

### Exercice 3 — Réécrire une spec générée

Ce test passe sur ta machine. Liste ses défauts et réécris-le.

```js
// e2e/places.spec.js — version générée
import { expect, test } from '@playwright/test';

test('met à jour les places après inscription', async ({ page, request }) => {
  await request.post('/api/test/reset');
  await page.goto('/');
  await page.waitForTimeout(1000);
  await page.fill('#name', 'Awa Diallo');
  await page.fill('#email', 'awa@example.fr');
  await page.selectOption('select', '1');
  await page.click('button[type=submit]');
  await page.waitForTimeout(1000);
  const seats = await page.locator('ul > li:nth-child(1) > p:nth-child(3)').textContent();
  expect(seats).toBe('2 place(s) restante(s)');
});
```

:::solution
Défauts :

- deux `waitForTimeout(1000)` : 2 secondes perdues à chaque exécution, et un échec dès que le
  serveur met plus d’une seconde à répondre ;
- des sélecteurs CSS (`#name`, `select`, `button[type=submit]`, `nth-child`) : ils dépendent
  des identifiants et de l’ordre des éléments, pas de ce que voit l’utilisateur, et ne
  vérifient pas que les champs ont une étiquette ;
- `selectOption('select', '1')` choisit par la valeur technique `1`, pas par le nom de
  l’atelier ;
- `textContent()` puis `toBe` : lecture unique, sans attente ;
- rien ne garantit que le premier élément de liste est « Réparer son vélo ».

```js
// e2e/places.spec.js — version corrigée
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ request }) => {
  await request.post('/api/test/reset');
});

test('met à jour les places après inscription', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Nom' }).fill('Awa Diallo');
  await page.getByRole('textbox', { name: 'Adresse électronique' }).fill('awa@example.fr');
  await page.getByRole('combobox', { name: 'Atelier' }).selectOption('Réparer son vélo');
  await page.getByRole('button', { name: 'M’inscrire' }).click();

  const bike = page.getByRole('listitem').filter({ hasText: 'Réparer son vélo' });
  await expect(bike).toContainText('2 place(s) restante(s)');
});
```

Pour comparer, garde l’ancienne version sous le nom `e2e/places-genere.spec.js` et lance
les deux :

```text
  ✓  1 [chromium] › e2e/places-genere.spec.js:4:1 › met à jour les places après inscription (2.3s)
  ✓  2 [chromium] › e2e/places.spec.js:8:1 › met à jour les places après inscription (283ms)
```

Les deux versions passent ; la version générée prend 2,3 s au lieu de 0,28 s, et elle
échouera le jour où le serveur sera lent ou la liste réordonnée. Un test qui passe n’est pas
forcément un bon test : il faut aussi se demander quand il échouerait, et pour quelle raison.
:::

## Récapitulatif

- Un test de bout en bout construit l’application, démarre le vrai serveur et joue un
  parcours dans un vrai navigateur : peu nombreux, pour les parcours essentiels.
- Installation : `npm init playwright@latest`, ou `npm install --save-dev @playwright/test`
  puis `npx playwright install --with-deps chromium`. Ignore `test-results/` et
  `playwright-report/` dans Git.
- `webServer` construit et démarre l’application avant les tests ; `baseURL` raccourcit les
  `goto`.
- Localisateurs par rôle et nom (`getByRole`, `filter({ hasText })`), résolus à chaque usage ;
  actions avec attente automatique ; assertions web-first `await expect(localisateur)…`.
- Chaque test a un contexte de navigation vierge, mais le serveur est partagé : remise à zéro
  dans `beforeEach` et `workers: 1` tant que les données sont communes.
- `page.route` force une réponse (`fulfill`), la laisse passer (`continue`) ou coupe le réseau
  (`abort`), à poser avant `goto`, et à réserver aux états difficiles à obtenir.
- Déboguer : `--headed`, `--debug`, `--ui`, `--trace on` et `show-trace`, `--last-failed`.
- En CI : `npx playwright install --with-deps`, `forbidOnly`, relances lues comme des bugs,
  traces et rapport conservés.
