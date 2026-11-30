import { expect, test, type Page } from '@playwright/test';

const TABS = [
  { name: 'Today', hash: '#/today' },
  { name: 'Flights', hash: '#/flights' },
  { name: 'Fly', hash: '#/fly' },
  { name: 'Packs', hash: '#/packs' },
  { name: 'More', hash: '#/more' },
];

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });

test('opens on Today and every tab is a hash route', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveURL(/\/DroneDesktop\/#\/today$/);
  for (const tab of TABS) {
    await nav(page).getByRole('link', { name: tab.name }).click();
    await expect(page).toHaveURL(new RegExp(`/DroneDesktop/${tab.hash}$`));
    await expect(page.getByRole('heading', { level: 1, name: tab.name })).toBeVisible();
    await expect(nav(page).getByRole('link', { name: tab.name })).toHaveAttribute('aria-current', 'page');
  }
});

test('deep links and the back button work on the sub-path', async ({ page }) => {
  await page.goto('./#/packs/new');
  await expect(page.getByRole('heading', { level: 1, name: 'Add packs' })).toBeVisible();
  await nav(page).getByRole('link', { name: 'More' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'More' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/DroneDesktop\/#\/packs\/new$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Add packs' })).toBeVisible();
});

test('the five tabs load offline after the first visit, fonts included', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first visit has no controller yet; reload so the precached worker serves the page.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  for (const tab of TABS) {
    await page.goto(`./${tab.hash}`);
    await expect(page.getByRole('heading', { level: 1, name: tab.name })).toBeVisible();
  }
  const loadedFamilies = await page.evaluate(async () => {
    await document.fonts.ready;
    const loaded = [...document.fonts].filter((face) => face.status === 'loaded');
    return [...new Set(loaded.map((face) => face.family.replaceAll('"', '')))].sort();
  });
  expect(loadedFamilies).toEqual(['Barlow Semi Condensed', 'Fraunces']);
  expect(errors).toEqual([]);
});

test('is installable: manifest and an active service worker scoped to the sub-path', async ({ page }) => {
  await page.goto('./');
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await page.request.get(new URL(manifestHref!, page.url()).href)).json();
  expect(manifest).toMatchObject({
    name: 'DroneDesktop',
    short_name: 'Drone Log',
    display: 'standalone',
    start_url: '/DroneDesktop/',
    scope: '/DroneDesktop/',
  });
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(true);
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(new URL(scope).pathname).toBe('/DroneDesktop/');
});

test('a malformed deep link falls back to Today', async ({ page }) => {
  await page.goto('./#/packs/%E0');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
});

test('no horizontal overflow and 44px tap targets at phone width', async ({ page }) => {
  for (const tab of TABS) {
    await page.goto(`./${tab.hash}`);
    await expect(page.getByRole('heading', { level: 1, name: tab.name })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
  for (const link of await nav(page).getByRole('link').all()) {
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
});
