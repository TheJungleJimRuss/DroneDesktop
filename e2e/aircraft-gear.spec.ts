import { expect, test, type Page } from '@playwright/test';

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

// each worker runs one test at a time, so one list per worker is enough
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));

async function addItem(page: Page, button: 'Add aircraft' | 'Add gear', name: string, choice: string, note = '') {
  await page.getByRole('link', { name: button }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('radio', { name: choice, exact: true }).check();
  if (note) await page.getByLabel(/Note/).fill(note);
  await page.getByRole('button', { name: button }).click();
  await expect(h1(page, 'Aircraft & gear')).toBeVisible();
}

test('first run: Fly offers only "Add your first aircraft", which comes straight back', async ({ page }) => {
  await page.goto('./#/fly');
  const first = page.getByRole('link', { name: 'Add your first aircraft' });
  await expect(first).toBeVisible();
  await first.click();
  await expect(h1(page, 'Your first aircraft')).toBeVisible();
  await page.getByLabel('Name').fill('Nazgul 5');
  await page.getByRole('radio', { name: 'FPV' }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();

  await expect(page).toHaveURL(/#\/fly$/);
  await expect(h1(page, 'Fly')).toBeVisible();
  await expect(first).toHaveCount(0);
  // Back leaves Fly instead of reopening the form
  await page.goBack();
  await expect(page).not.toHaveURL(/new-aircraft/);
});

test('the form asks for a kind before adding', async ({ page }) => {
  await page.goto('./#/fly/new-aircraft');
  await page.getByLabel('Name').fill('No kind');
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Your first aircraft')).toBeVisible();
  // a deep-linked form cancels to Fly
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('link', { name: 'Add your first aircraft' })).toBeVisible();
});

test('More › Aircraft & gear groups, edits, retires, un-retires and deletes', async ({ page }) => {
  await page.goto('./#/more');
  await page.getByRole('link', { name: 'Aircraft & gear' }).click();
  await expect(h1(page, 'Aircraft & gear')).toBeVisible();

  await addItem(page, 'Add aircraft', 'Mini 4', 'Camera');
  await addItem(page, 'Add aircraft', 'Nazgul', 'FPV', '6S freestyle');
  await addItem(page, 'Add aircraft', 'Apex', 'FPV');
  await addItem(page, 'Add gear', 'Boxer', 'Radio');
  await addItem(page, 'Add gear', 'Goggles 3', 'Goggles');

  const headings = page.getByRole('heading', { level: 2 });
  await expect(headings).toHaveText(['FPV aircraft', 'Camera aircraft', 'Radios', 'Goggles']);
  const fpv = page.locator('section').filter({ has: page.getByText('FPV aircraft') });
  await expect(fpv.getByRole('link')).toHaveText([/^Apex/, /^Nazgul.*6S freestyle/]);

  // edit name, kind and note
  await page.getByRole('link', { name: /^Apex/ }).click();
  await page.getByLabel('Name').fill('Apex 5');
  await page.getByRole('radio', { name: 'Camera', exact: true }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  const camera = page.locator('section').filter({ has: page.getByText('Camera aircraft') });
  await expect(camera.getByRole('link')).toHaveText([/^Apex 5/, /^Mini 4/]);

  // retire, then find it behind Show retired and un-retire it
  await page.getByRole('link', { name: /^Mini 4/ }).click();
  await page.getByRole('button', { name: 'Retire' }).click();
  await expect(page.getByRole('button', { name: 'Un-retire' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('link', { name: /^Mini 4/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show retired (1)' }).click();
  await page.getByRole('link', { name: /^Mini 4/ }).click();
  await page.getByRole('button', { name: 'Un-retire' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(camera.getByRole('link')).toHaveText([/^Apex 5/, /^Mini 4/]);

  // delete asks first, and Keep it backs out
  await page.getByRole('link', { name: /^Boxer/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Boxer' }).click();
  await expect(h1(page, 'Aircraft & gear')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Boxer/ })).toHaveCount(0);
  await expect(headings).toHaveText(['FPV aircraft', 'Camera aircraft', 'Goggles']);
});

test('Aircraft & gear and its form fit a phone with 44px tap targets', async ({ page }) => {
  await page.goto('./#/more/gear');
  await addItem(page, 'Add gear', 'A very long name for a charger that keeps going on', 'Charger');
  for (const hash of ['#/more', '#/more/gear', '#/more/gear/new-gear', '#/more/gear/gear/1']) {
    await page.goto(`./${hash}`);
    await expect(h1(page, /./)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const main = page.getByRole('main');
    for (const target of await main.locator('a, button, label:has(input[type=radio])').all()) {
      const box = (await target.boundingBox())!;
      expect(box.height, await target.innerText()).toBeGreaterThanOrEqual(44);
      expect(box.width, await target.innerText()).toBeGreaterThanOrEqual(44);
    }
  }
});
