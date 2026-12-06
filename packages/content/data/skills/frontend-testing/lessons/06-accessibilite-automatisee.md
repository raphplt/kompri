---
title: Automatiser les vérifications d’accessibilité
summary: Ajouter axe aux tests Playwright, choisir les règles WCAG à vérifier, lire un rapport de violation jusqu’à la correction, tester les différents états de la page, et savoir ce que l’outil ne verra jamais (clavier, sens, lecteur d’écran).
durationMinutes: 70
sources:
  - title: Playwright — Accessibility testing
    url: https://playwright.dev/docs/accessibility-testing
  - title: W3C — How to Meet WCAG (Quick Reference)
    url: https://www.w3.org/WAI/WCAG22/quickref/
  - title: MDN — Accessibilité
    url: https://developer.mozilla.org/fr/docs/Web/Accessibility
  - title: DINUM — Accessibilité numérique (RGAA)
    url: https://accessibilite.numerique.gouv.fr/
---

Une interface accessible peut être utilisée par tout le monde : au clavier seul, avec un
lecteur d’écran qui lit la page à voix haute, avec une vue faible ou une perception réduite
des couleurs. Les règles de référence sont les **WCAG** (*Web Content Accessibility
Guidelines*), publiées par le W3C ; en France, le **RGAA** s’appuie sur elles et s’impose
notamment aux services publics.

Tes tests vérifient déjà une partie de l’accessibilité sans le dire : `getByRole('textbox',
{ name: 'Nom' })` échoue si le champ n’a pas de nom accessible, `toHaveAccessibleDescription`
vérifie le lien entre un champ et son erreur. Mais personne n’écrit à la main un test pour le
contraste de chaque paragraphe ou l’unicité de chaque `id`. C’est le travail d’un moteur de
règles : **axe-core**, de la société Deque, que l’on branche sur Playwright avec
`@axe-core/playwright`. Cette leçon l’ajoute à la suite de bout en bout, apprend à lire ce
qu’il répond, puis délimite précisément ce qu’il ne peut pas vérifier.

## Installer et lancer une première analyse

```bash
npm install --save-dev @axe-core/playwright
```

Le paquet fournit une classe, `AxeBuilder`, qui injecte axe-core dans la page ouverte par
Playwright, l’exécute et renvoie un rapport.

```js
// e2e/accessibilite.spec.js — vérifications automatiques avec axe
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Garde l'essentiel de chaque violation : un échec lisible.
function summarize(violations) {
  return violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }));
}

test.beforeEach(async ({ request }) => {
  await request.post('/api/test/reset');
});

test('la page d’accueil ne présente pas de violation détectable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Ateliers à venir' })).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();

  expect(summarize(results.violations)).toEqual([]);
});

test('le formulaire en erreur reste accessible', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'M’inscrire' }).click();
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveAttribute('aria-invalid', 'true');

  const results = await new AxeBuilder({ page })
    .include('form')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();

  expect(summarize(results.violations)).toEqual([]);
});
```

```bash
npx playwright test e2e/accessibilite.spec.js
```

```text
Running 2 tests using 1 worker

  ✓  1 [chromium] › e2e/accessibilite.spec.js:19:1 › la page d’accueil ne présente pas de violation détectable (694ms)
  ✓  2 [chromium] › e2e/accessibilite.spec.js:28:1 › le formulaire en erreur reste accessible (639ms)

  2 passed (3.1s)
```

Points importants :

- **Attendre l’état à analyser.** axe analyse la page au moment de `analyze()`. Sans le
  `toBeVisible` du titre, il examinerait l’écran « Chargement des ateliers… », pas la liste.
- **`withTags(['wcag2a', 'wcag2aa'])`** limite l’analyse aux règles qui correspondent aux
  niveaux A et AA des WCAG 2.0, l’objectif habituel. Sans `withTags`, axe exécute toutes ses
  règles, y compris des « bonnes pratiques » qui ne sont pas des exigences des WCAG. Tu peux
  ajouter `'wcag21a'`, `'wcag21aa'`, `'wcag22aa'` pour les critères ajoutés par les versions
  suivantes.
- **`include('form')`** restreint l’analyse à une partie de la page (sélecteur CSS) ;
  `exclude(…)` en retire une partie, par exemple un composant tiers que tu ne maîtrises pas.
  Utilise-les avec parcimonie : une exclusion est une dette à justifier.
- **`summarize`** n’est pas obligatoire, mais `expect(results.violations).toEqual([])`
  afficherait en cas d’échec des centaines de lignes de JSON. Le résumé garde la règle,
  l’impact, l’aide et les éléments visés.

## Lire un rapport de violation

Une designer propose d’adoucir les détails des ateliers :

```css
/* Les détails d'un atelier, en gris discret */
li p {
  color: #999999;
}
```

Les tests Vitest passent tous : ils n’importent pas `index.css` (seul `main.jsx` le fait), et
jsdom ne dessine rien. Le test d’accessibilité, lui, échoue dans un vrai navigateur :

```text
  ✘  1 [chromium] › e2e/accessibilite.spec.js:19:1 › la page d’accueil ne présente pas de violation détectable (718ms)
  ✓  2 [chromium] › e2e/accessibilite.spec.js:28:1 › le formulaire en erreur reste accessible (751ms)

  1) [chromium] › e2e/accessibilite.spec.js:19:1 › la page d’accueil ne présente pas de violation détectable

    Error: expect(received).toEqual(expected) // deep equality

    - Expected  -  1
    + Received  + 15

    - Array []
    + Array [
    +   Object {
    +     "help": "Elements must meet minimum color contrast ratio thresholds",
    +     "impact": "serious",
    +     "rule": "color-contrast",
    +     "targets": Array [
    +       "li:nth-child(1) > p:nth-child(2)",
    +       "li:nth-child(1) > p:nth-child(3)",
    +       "li:nth-child(2) > p:nth-child(2)",
    +       "li:nth-child(2) > p:nth-child(3)",
    +       "li:nth-child(3) > p:nth-child(2)",
    +       "li:nth-child(3) > p:nth-child(3)",
    +     ],
    +   },
    + ]
```

Le second test passe : il n’analyse que le formulaire, où il n’y a pas d’élément de liste.

### Les champs d’une violation

Pour aller plus loin que le résumé, affiche une violation brute (ici avec `console.log`, dans
un test d’exploration) :

```js
// e2e/rapport.spec.js — explorer le rapport brut d'axe
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('affiche le rapport', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Ateliers à venir' })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();

  console.log('violations :', results.violations.length);
  console.log('passes :', results.passes.length);
  console.log('incomplete :', results.incomplete.length);
  console.log('inapplicable :', results.inapplicable.length);

  const [first] = results.violations;
  if (first) {
    const node = first.nodes[0];
    console.log(JSON.stringify({
      id: first.id,
      impact: first.impact,
      tags: first.tags,
      description: first.description,
      helpUrl: first.helpUrl,
      node: { html: node.html, target: node.target, failureSummary: node.failureSummary },
      data: node.any[0]?.data,
    }, null, 2));
  }
});
```

```text
violations : 1
passes : 22
incomplete : 0
inapplicable : 38
{
  "id": "color-contrast",
  "impact": "serious",
  "tags": [
    "cat.color",
    "wcag2aa",
    "wcag143",
    "TTv5",
    "TT13.c",
    "EN-301-549",
    "EN-9.1.4.3",
    "ACT",
    "RGAAv4",
    "RGAA-3.2.1"
  ],
  "description": "Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds",
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/color-contrast?application=playwright",
  "node": {
    "html": "<p>16 janvier 2027</p>",
    "target": [
      "li:nth-child(1) > p:nth-child(2)"
    ],
    "failureSummary": "Fix any of the following:\n  Element has insufficient color contrast of 2.84 (foreground color: #999999, background color: #ffffff, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1"
  },
  "data": {
    "fgColor": "#999999",
    "bgColor": "#ffffff",
    "contrastRatio": 2.84,
    "fontSize": "12.0pt (16px)",
    "fontWeight": "normal",
    "messageKey": null,
    "expectedContrastRatio": "4.5:1"
  }
}
```

| Champ | Ce qu’il dit |
| --- | --- |
| `id` | la règle d’axe, ici `color-contrast` |
| `impact` | gravité estimée : `minor`, `moderate`, `serious` ou `critical` |
| `tags` | les référentiels concernés : `wcag2aa` (niveau AA des WCAG 2), `wcag143` (critère 1.4.3, « Contraste (minimum) »), `RGAA-3.2.1` (critère du RGAA)… |
| `description`, `help` | la règle en une phrase |
| `helpUrl` | une page d’explication de la règle, avec des exemples de correction |
| `nodes` | un élément par endroit fautif |
| `nodes[].html`, `nodes[].target` | l’extrait HTML et un sélecteur CSS pour le retrouver |
| `nodes[].failureSummary` | ce qui ne va pas, et ce qui suffirait à corriger (« Fix any of the following ») |
| `nodes[].any[].data` | les mesures : ici, couleurs et contraste calculés |

Le rapport contient quatre listes : `violations` (règles en échec), `passes` (règles
vérifiées avec succès), `inapplicable` (règles sans élément concerné, par exemple aucune image
sur la page) et `incomplete` (cas qu’axe n’a pas su trancher, voir plus bas).

### Corriger : comprendre le contraste

Le critère 1.4.3 des WCAG exige un rapport de contraste d’au moins **4,5:1** entre un texte et
son fond (3:1 pour un grand texte : 18 points, ou 14 points en gras). Le rapport se calcule à
partir de la luminance relative des deux couleurs, une formule définie par les WCAG. Exécute
ce bloc :

```js
// Luminance relative d'une couleur #rrggbb, selon la formule des WCAG
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground, background) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

for (const color of ['#999999', '#767676', '#595959', '#1f2328']) {
  const ratio = contrastRatio(color, '#ffffff');
  console.log(color, ratio.toFixed(2), ratio >= 4.5 ? 'conforme AA' : 'insuffisant');
}
```

```text
#999999 2.85 insuffisant
#767676 4.54 conforme AA
#595959 7.00 conforme AA
#1f2328 15.80 conforme AA
```

Le rapport exact pour `#999999` vaut 2,849… : axe l’affiche coupé au centième (2.84), le bloc
l’arrondit (2.85). `#767676` est le gris le plus clair qui passe sur fond blanc, de justesse ;
`#595959` laisse une marge confortable (7:1 est le seuil du niveau AAA). Remplace la couleur
par `#595959` : les deux tests repassent.

La correction est dans le CSS, pas dans le test. N’ajoute jamais `exclude` ou
`disableRules(['color-contrast'])` pour faire passer un test : tu supprimerais la vérification,
pas le problème.

### Un oubli plus grave : l’étiquette

Autre régression fréquente, l’attribut `htmlFor` disparaît lors d’un réusinage :

```diff
-        <label htmlFor="name">Nom</label>
+        <label>Nom</label>
         <input type="text" autoComplete="name" {...fieldProps('name')} />
```

```text
    +   Object {
    +     "help": "Form elements must have labels",
    +     "impact": "critical",
    +     "rule": "label",
    +     "targets": Array [
    +       "#name",
    +     ],
    +   },
```

Le `failureSummary` de cette violation liste tout ce qui aurait suffi à nommer le champ :

```text
Fix any of the following:
  Element does not have an implicit (wrapped) <label>
  Element does not have an explicit <label>
  aria-label attribute does not exist or is empty
  aria-labelledby attribute does not exist, references elements that do not exist or references elements that are empty
  Element has no title attribute
  Element has no placeholder attribute
  Element's default semantics were not overridden with role="none" or role="presentation"
```

« Any of the following » : une seule de ces solutions suffit à faire taire la règle, mais
elles ne se valent pas. Une étiquette visible reliée par `htmlFor` (« explicit `<label>` »)
est la bonne ; `title` ou `placeholder` passeraient la règle sans aider grand monde. Remarque
aussi que le second test échoue avant même d’appeler axe : `getByRole('textbox', { name: 'Nom'
})` ne trouve plus le champ. Les localisateurs par rôle sont déjà des tests d’accessibilité.

## Tester les états, pas seulement la page d’accueil

axe ne voit que le DOM présent au moment de l’analyse. Un message d’erreur mal relié, un
bouton « Réessayer » sans nom, une modale : tout ce qui n’apparaît qu’après une action doit
être analysé **dans cet état**. C’est le rôle du second test, qui soumet le formulaire vide
avant d’analyser. Les états qui méritent une analyse dans l’application :

| État | Comment l’obtenir |
| --- | --- |
| liste chargée | `goto` puis attendre le titre |
| formulaire en erreur | soumettre vide, attendre `aria-invalid` |
| erreur de chargement | `page.route` qui répond 500 (exercice 1) |
| confirmation affichée | parcours complet d’inscription |

N’analyse pas pour autant chaque test : une analyse coûte quelques centaines de
millisecondes. Un test par état visuellement distinct suffit.

## Ce qu’axe ne voit pas

Lance axe sur cette page :

```js
// e2e/limites.spec.js — ce qu'axe ne voit pas
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('une page pleine de problèmes… invisibles pour axe', async ({ page }) => {
  await page.setContent(`
    <!doctype html>
    <html lang="fr">
      <head><title>Ateliers</title></head>
      <body>
        <main>
          <h1>Ateliers du quartier</h1>
          <img src="velo.jpg" alt="photo">
          <p>Pour t’inscrire, <a href="/inscription">clique ici</a>.</p>
          <div class="button" onclick="alert('Inscrit')">S’inscrire</div>
          <label for="email">Nom</label>
          <input id="email" type="email">
          <button style="outline: none">Envoyer</button>
        </main>
      </body>
    </html>
  `);

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  console.log(results.violations.map((v) => v.id));
  console.log(results.incomplete.map((v) => v.id));
  expect(results.violations).toEqual([]);
});
```

```text
[]
[]
  ✓  1 [chromium] › e2e/limites.spec.js:5:1 › une page pleine de problèmes… invisibles pour axe (489ms)
```

Aucune violation, rien à vérifier. Pourtant :

- `alt="photo"` existe, mais ne dit rien de l’image ; seul un humain sait si un texte
  alternatif est **pertinent** ;
- « clique ici » est un lien vague : dans la liste des liens qu’un lecteur d’écran propose,
  il ne dit pas où il mène ;
- le `div` cliquable n’est pas atteignable au clavier : pas de focus, pas d’activation avec
  Entrée, pas de rôle de bouton ;
- l’étiquette « Nom » est reliée à un champ d’adresse électronique : la règle `label` est
  satisfaite, le sens est faux ;
- `outline: none` supprime l’indicateur de focus du bouton : au clavier, on ne sait plus où
  l’on est.

axe vérifie des règles **mesurables** dans le DOM : présence d’un nom, contraste calculable,
attributs ARIA valides, structure correcte. Il ne juge ni le sens, ni le parcours, ni
l’expérience. Un rapport vide signifie « aucun problème détectable automatiquement », pas
« accessible ».

### Les résultats « incomplets »

Entre les deux, axe signale ce qu’il n’a pas pu trancher dans `incomplete` :

```js
// e2e/incomplet.spec.js — ce qu'axe ne sait pas trancher
import AxeBuilder from '@axe-core/playwright';
import { test } from '@playwright/test';

test('un texte sur un dégradé', async ({ page }) => {
  await page.setContent(`
    <!doctype html>
    <html lang="fr">
      <head><title>Ateliers</title></head>
      <body>
        <main>
          <h1>Ateliers du quartier</h1>
          <p style="color: #ffffff; background: linear-gradient(#1f6feb, #a5d6ff)">
            Inscriptions ouvertes jusqu’au 10 janvier
          </p>
        </main>
      </body>
    </html>
  `);

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  console.log('violations :', results.violations.map((v) => v.id));
  for (const item of results.incomplete) {
    console.log('à vérifier :', item.id, '—', item.nodes[0].failureSummary);
  }
});
```

```text
violations : []
à vérifier : color-contrast — Fix any of the following:
  Element's background color could not be determined due to a background gradient
```

Le test passe, car il ne vérifie que `violations`. Le texte blanc sur le bas clair du dégradé
est pourtant peu lisible. Les éléments `incomplete` sont une **liste de vérifications
manuelles** : lis-la quand tu ajoutes ou modifies une analyse, au lieu de l’ignorer.

### Les vérifications manuelles

Automatiser axe ne dispense pas de deux vérifications à faire soi-même, à chaque
fonctionnalité visible :

1. **Au clavier seul.** Débranche la souris : `Tab` et `Maj+Tab` pour avancer et reculer,
   `Entrée` pour activer un lien ou un bouton, `Espace` pour une case à cocher, les flèches
   dans une liste déroulante. Tout doit être atteignable, dans un ordre logique, avec un focus
   toujours visible, et sans piège dont on ne peut pas sortir. Une partie de cette vérification
   peut devenir un test Playwright (exercice 1 de la leçon 5) ; la lisibilité du focus, non.
2. **Avec un lecteur d’écran**, sur les parcours principaux : NVDA (gratuit) sous Windows,
   VoiceOver intégré à macOS et iOS, TalkBack sur Android. Écoute ce qui est annoncé :
   l’étiquette de chaque champ, l’erreur quand elle apparaît, la confirmation dans la zone
   `role="status"`.

Rien ne remplace enfin le retour de personnes qui utilisent ces technologies au quotidien.

## Pièges courants

1. **Analyser trop tôt**, pendant le chargement : attends l’état voulu avec une assertion
   web-first avant `analyze()`.
2. **Oublier `withTags`** et se retrouver avec des règles de bonnes pratiques mêlées aux
   exigences, ou n’indiquer que `'wcag2a'` : les contrastes (niveau AA) ne sont alors plus
   vérifiés.
3. **`expect(results.violations).toEqual([])` brut** : un échec illisible. Résume.
4. **`exclude` ou `disableRules` pour faire passer le test** : corrige le code.
5. **N’analyser que la page d’accueil** : les erreurs, confirmations et fenêtres n’existent
   qu’après une action.
6. **Lire un rapport vide comme un certificat** d’accessibilité, et ignorer `incomplete`.
7. **Choisir la solution la plus facile du `failureSummary`** (`title`, `placeholder`) au lieu
   d’une étiquette visible.

## Exercices

### Exercice 1 — L’état d’erreur de chargement

Ajoute un test d’accessibilité pour l’écran affiché quand `GET /api/workshops` répond 500 :
message d’erreur et bouton « Réessayer ».

:::solution
```js
// e2e/accessibilite.spec.js — test ajouté
test('l’erreur de chargement reste accessible', async ({ page }) => {
  await page.route('**/api/workshops', (route) =>
    route.fulfill({ status: 500, json: { error: 'Panne simulée' } }),
  );
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();

  expect(summarize(results.violations)).toEqual([]);
});
```

```text
  ✓  3 [chromium] › e2e/accessibilite.spec.js:41:1 › l’erreur de chargement reste accessible (535ms)
```

- La route est posée avant `goto` : sinon la liste normale s’afficherait.
- L’attente du bouton garantit qu’axe analyse l’état d’erreur, pas le chargement.
- Le test réutilise `summarize`, défini dans le même fichier.
- Pour aller plus loin, demande-toi ce qu’axe ne vérifie pas ici : que le message d’erreur
  soit **annoncé** par un lecteur d’écran quand il apparaît. Dans l’application, il est
  affiché hors de la zone `role="status"` : un utilisateur de lecteur d’écran ne l’entend pas
  sans aller le chercher. C’est une amélioration à discuter, qu’aucun outil n’a signalée.
:::

### Exercice 2 — Lire, puis corriger

Après une modification, le test de l’accueil échoue avec ce résumé :

```text
    +   Object {
    +     "help": "Form elements must have labels",
    +     "impact": "critical",
    +     "rule": "label",
    +     "targets": Array [
    +       "#name",
    +     ],
    +   },
```

Que signifie chaque champ ? Où chercher dans le code ? Propose deux corrections qui feraient
passer la règle et explique laquelle choisir. Quel autre test de la suite a dû échouer en
même temps ?

:::solution
- `rule: "label"` : la règle « les éléments de formulaire doivent avoir une étiquette » ;
  `impact: "critical"` : sans nom, un lecteur d’écran annonce seulement « zone de texte » ;
  `targets: ["#name"]` : l’élément d’`id` `name`, le champ du nom dans `RegistrationForm`.
- Dans le code : l’étiquette `<label>Nom</label>` n’est plus reliée au champ (attribut
  `htmlFor` supprimé), ou le champ a changé d’`id`.
- Corrections possibles : rétablir `<label htmlFor="name">Nom</label>`, ou ajouter
  `aria-label="Nom"` au champ. La première est la bonne : l’étiquette reste **visible** pour
  tout le monde, et cliquer dessus place le focus dans le champ. `aria-label` nommerait le
  champ pour les technologies d’assistance uniquement, alors qu’une étiquette visible existe
  déjà à côté. Un `placeholder` ferait aussi passer la règle, mais disparaît dès qu’on tape.
- Tous les tests qui cherchent `getByRole('textbox', { name: 'Nom' })` échouent aussi, avec
  `element(s) not found` : le parcours d’inscription, le formulaire vide, le test
  d’accessibilité du formulaire en erreur. Si seuls des tests par `id` ou par `data-testid`
  existaient, aucun d’eux n’aurait vu le problème.
:::

### Exercice 3 — Ce que l’outil a laissé passer

Reprends la page de la section « Ce qu’axe ne voit pas ». Pour chacun des cinq problèmes,
indique comment tu le détecterais (test Playwright possible, vérification manuelle, relecture
de code) et comment tu le corrigerais.

:::solution
| Problème | Détection | Correction |
| --- | --- | --- |
| `alt="photo"` | relecture humaine : seul un humain juge la pertinence | décrire ce que l’image apporte, ou `alt=""` si elle est décorative |
| lien « clique ici » | relecture, ou écoute de la liste des liens au lecteur d’écran | un texte de lien explicite : « s’inscrire à un atelier » |
| `div` cliquable | test au clavier (manuel, ou Playwright : `Tab` puis `toBeFocused` échoue) | un vrai `<button type="button">` |
| étiquette « Nom » sur l’adresse | relecture ; un test `getByRole('textbox', { name: 'Adresse électronique' })` échouerait | corriger le texte de l’étiquette |
| `outline: none` | test manuel au clavier : le focus est invisible | supprimer la règle, ou styler `:focus-visible` avec un contour contrasté |

Pour le `div`, un test Playwright le montre en deux lignes : le focus placé sur le lien
« clique ici », `Tab` mène directement au champ suivant
(`await expect(page.getByRole('textbox', { name: 'Nom' })).toBeFocused()` passe), et
`page.getByRole('button', { name: 'S’inscrire' })` ne trouve aucun élément, puisque le `div`
n’a pas de rôle. Les localisateurs par rôle, l’analyse axe, les
tests au clavier et l’écoute au lecteur d’écran se complètent : aucun ne suffit seul.
:::

## Récapitulatif

- `@axe-core/playwright` : `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()`
  dans un test Playwright, après avoir attendu l’état à analyser.
- `include` et `exclude` ciblent une zone ; `exclude` et `disableRules` ne servent jamais à
  faire taire une violation réelle.
- Un rapport a quatre listes : `violations`, `passes`, `incomplete`, `inapplicable`. Chaque
  violation a une règle (`id`), un impact, des `tags` (critères WCAG et RGAA), une `helpUrl`
  et des `nodes` avec `target`, `html` et `failureSummary`.
- Résume les violations pour obtenir un échec lisible, puis corrige le code : contraste d’au
  moins 4,5:1 pour un texte courant, étiquette visible reliée par `htmlFor`.
- Analyse chaque état distinct : liste, formulaire en erreur, erreur de chargement.
- axe ne juge ni le sens (texte alternatif, intitulé d’un lien, étiquette juste), ni le
  parcours au clavier, ni la visibilité du focus, ni ce qu’annonce un lecteur d’écran : ces
  vérifications restent manuelles, et `incomplete` liste ce qu’il faut revoir.
