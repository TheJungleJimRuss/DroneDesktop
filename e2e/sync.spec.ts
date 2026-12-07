import { expect, test, type Page } from '@playwright/test';

// Nothing here reaches Firebase: playwright.config.ts resolves only localhost.

/** Whether the page has fetched the sign-in and storage code. */
const sdkFetched = (page: Page) => page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('firebase-sdk')));

/** Requests the page makes to anywhere but the app's own server. */
function outsideRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== 'localhost') urls.push(url.href);
  });
  return urls;
}

test('with sync off the app never loads the sync service, online or offline', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  const outside = outsideRequests(page);
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  expect(await sdkFetched(page)).toBe(false);

  await context.setOffline(true);
  await page.goto('./#/more/gear');
  await page.reload();
  await page.getByRole('link', { name: 'Add aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(page.getByRole('main').getByText('Nazgul')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('main').getByText('Nazgul')).toBeVisible();

  // the Sync page itself opens offline, and does not try to fetch anything
  await page.goto('./#/more/sync');
  await expect(page.getByRole('status')).toHaveText('Off. The logbook stays on this device only.');
  await expect(page.getByRole('button', { name: 'Turn on sync' })).toBeEnabled();
  expect(await sdkFetched(page)).toBe(false);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('the Sync page fetches the sign-in code ahead of the tap, and fits a phone', async ({ page, context }) => {
  // answered here, so nothing leaves this computer
  await context.route(/^https:\/\//, (route) => route.abort());
  const outside = outsideRequests(page);
  await page.goto('./#/more');
  await expect(page.getByRole('link', { name: /^Sync/ })).toBeVisible();
  expect(await sdkFetched(page)).toBe(false);
  await page.getByRole('link', { name: /^Sync/ }).click();
  await expect.poll(() => sdkFetched(page)).toBe(true);
  // the Google window's helper is asked for too, before anything is tapped
  await expect.poll(() => outside.some((url) => url.startsWith('https://apis.google.com/'))).toBe(true);
  const button = await page.getByRole('button', { name: 'Turn on sync' }).boundingBox();
  expect(button!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
