import { expect, test } from '@playwright/test';

test('a visitor browses the path, a skill and a lesson', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Kompri/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await page
    .getByRole('link', { name: /^JavaScript : valeurs, types et variables/ })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'JavaScript : valeurs, types et variables',
  );
  await page.getByRole('link', { name: 'Commencer le cours' }).click();
  await expect(page.locator('article pre code').first()).toBeVisible();
  // Code blocks are highlighted on the server.
  await expect(page.locator('article .hljs-keyword').first()).toBeVisible();
  await page.getByRole('button', { name: /tuteur IA/ }).click();
  await expect(
    page.getByText('Connecte-toi pour utiliser le tuteur.'),
  ).toBeVisible();
});

test('a visitor jumps to a domain of the path', async ({ page }) => {
  await page.goto('/');
  const heading = page.getByRole('heading', { name: 'Qualité et sécurité' });
  await expect(heading).not.toBeInViewport();
  await page
    .getByRole('navigation', { name: 'Aller à un domaine' })
    .getByRole('link', { name: /Qualité et sécurité/ })
    .click();
  await expect(heading).toBeInViewport();
});

test('a visitor runs and edits a lesson example in the sandbox', async ({
  page,
}) => {
  await page.goto('/competences/js-basics/executer-javascript');
  // The run button turns into "Arrêter": locate the example by position.
  const runnable = await page
    .locator('figure')
    .evaluateAll((figures) =>
      figures.findIndex((figure) => figure.textContent?.includes('Exécuter')),
    );
  const example = page.locator('figure').nth(runnable);
  await example.getByRole('button', { name: 'Exécuter' }).click();
  await expect(example.getByRole('status')).toHaveText(/^Terminé en \d+ ms$/);
  await expect(example.locator('.code-output pre')).toContainText(
    'Bonjour depuis Node.js',
  );
  // Edited code prints like Node.js, and stays away from the network.
  await example.getByRole('button', { name: 'Modifier' }).click();
  await example
    .getByRole('textbox')
    .fill(
      "console.log({ list: [1, 2], ok: true });\nawait fetch('/').catch(() => console.log('réseau bloqué'));\nnull.x;",
    );
  await example.getByRole('button', { name: 'Exécuter' }).click();
  const output = example.locator('.code-output pre');
  await expect(output).toContainText('{ list: [ 1, 2 ], ok: true }');
  await expect(output).toContainText('réseau bloqué');
  await expect(output).toContainText(
    "Uncaught TypeError: Cannot read properties of null (reading 'x')",
  );
  await example.getByRole('textbox').fill('while (true) {}');
  await example.getByRole('button', { name: 'Exécuter' }).click();
  await expect(example.getByRole('button', { name: 'Arrêter' })).toBeVisible();
  await example.getByRole('button', { name: 'Arrêter' }).click();
  await expect(example.getByRole('status')).toHaveText('Arrêté.');
});

test('a visitor searches the lessons', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Rechercher' })
    .click();
  await page.getByRole('searchbox').fill('requetes parametrees');
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).toHaveURL(/q=requetes\+parametrees/);
  await expect(page.getByRole('heading', { level: 2 })).toContainText(
    'pour « requetes parametrees »',
  );
  await expect(page.locator('mark').first()).toBeVisible();
  await page
    .getByRole('link', { name: /Requêtes paramétrées/ })
    .first()
    .click();
  await expect(page).toHaveURL(/requetes-parametrees-et-injection$/);
});

test('legal pages and the sitemap are published', async ({ page, request }) => {
  for (const path of ['/mentions-legales', '/confidentialite', '/conditions']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  await page.goto('/mentions-legales');
  await expect(
    page.getByText('SIREN : 942 906 157', { exact: false }),
  ).toBeVisible();
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/competences/js-basics');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /oraux/');
});

test('an unknown page answers 404 with a way back', async ({ page }) => {
  const response = await page.goto('/competences/absente');
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('link', { name: 'Retour à l’accueil' }),
  ).toBeVisible();
});
