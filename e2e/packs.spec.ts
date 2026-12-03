import { expect, test, type Page } from '@playwright/test';

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));

async function addAircraft(page: Page, name: string, kind: 'FPV' | 'Camera') {
  await page.goto('./#/more/gear/new-aircraft');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('radio', { name: kind, exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Aircraft & gear')).toBeVisible();
}

const card = (page: Page, n: number) => page.getByRole('listitem').filter({ has: page.getByText(`Pack ${n}`, { exact: true }) });
const section = (page: Page, name: string) => page.getByRole('region', { name });

test('add a batch, advance states, count cycles, and see fits on both sides', async ({ page }) => {
  await addAircraft(page, 'Nazgul', 'FPV');
  await addAircraft(page, 'Mini 4', 'Camera');

  await page.goto('./#/packs');
  await expect(page.getByText('No packs yet')).toBeVisible();
  await page.getByRole('link', { name: 'Add packs' }).click();
  await expect(h1(page, 'Add packs')).toBeVisible();
  // two aircraft: nothing is preticked; fits are grouped FPV then Camera
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  await expect(page.getByRole('checkbox', { name: 'Nazgul' })).not.toBeChecked();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('radio', { name: '6S' }).check();
  await page.getByLabel(/Capacity/).fill('1300');
  await page.getByRole('checkbox', { name: 'Nazgul' }).check();
  await page.getByRole('button', { name: 'Add 3 packs' }).click();

  await expect(h1(page, 'Packs')).toBeVisible();
  const storage = section(page, 'Storage');
  await expect(storage.getByRole('listitem')).toHaveCount(3);
  await expect(card(page, 1)).toContainText('6S 1300');
  await expect(card(page, 1)).toContainText('0 cycles');
  await expect(card(page, 1)).toContainText('added today');
  await expect(storage.getByText(/^Pack \d$/)).toHaveText(['Pack 1', 'Pack 2', 'Pack 3']);

  // Storage -> Charged adds no cycle; Charged -> Used none; Used -> Charged one
  await card(page, 2).getByRole('button', { name: /Storage/ }).click();
  await expect(section(page, 'Charged').getByText('Pack 2', { exact: true })).toBeVisible();
  await card(page, 2).getByRole('button', { name: /Charged/ }).click();
  await expect(section(page, 'Used').getByText('Pack 2', { exact: true })).toBeVisible();
  await expect(card(page, 2)).toContainText('0 cycles');
  await card(page, 2).getByRole('button', { name: /Used/ }).click();
  await expect(section(page, 'Charged')).toContainText('1 cycle');

  // pack page: cycles, age, fits
  await card(page, 1).getByRole('link').click();
  await expect(h1(page, 'Pack 1')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Nazgul' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mini 4' })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Mini 4' }).check();
  // Used -> Storage from the pack page adds a cycle
  await page.getByRole('button', { name: 'Used', exact: true }).click();
  await page.getByRole('button', { name: 'Storage', exact: true }).click();
  await expect(page.getByText('1 cycle')).toBeVisible();

  // the aircraft side shows the same fits and edits them
  await page.goto('./#/more/gear');
  await page.getByRole('link', { name: /^Mini 4/ }).click();
  const fits = page.getByRole('region', { name: 'Packs that fit' });
  await expect(fits.getByRole('checkbox', { name: /Pack 1/ })).toBeChecked();
  await expect(fits.getByRole('checkbox', { name: /Pack 2/ })).not.toBeChecked();
  await fits.getByRole('checkbox', { name: /Pack 3/ }).check();
  await page.goto('./#/packs/3');
  await expect(page.getByRole('checkbox', { name: 'Mini 4' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Nazgul' })).toBeChecked();
});

test('Add packs from an aircraft page preticks it, and returns there', async ({ page }) => {
  await addAircraft(page, 'Nazgul', 'FPV');
  await addAircraft(page, 'Mini 4', 'Camera');
  await page.goto('./#/more/gear');
  await page.getByRole('link', { name: /^Mini 4/ }).click();
  await page.getByRole('link', { name: 'Add packs' }).click();
  await expect(page.getByRole('checkbox', { name: 'Mini 4' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Nazgul' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Add pack', exact: true }).click();
  await expect(h1(page, 'Mini 4')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Pack 1/ })).toBeChecked();
});

test('the only aircraft is preticked; numbers are never reused; retired is final and delete asks', async ({ page }) => {
  await addAircraft(page, 'Nazgul', 'FPV');
  await page.goto('./#/packs/new');
  await expect(page.getByRole('checkbox', { name: 'Nazgul' })).toBeChecked();
  await page.getByRole('button', { name: 'Add pack', exact: true }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await page.getByRole('link', { name: 'Add packs' }).click();
  await page.getByRole('button', { name: 'Add pack', exact: true }).click();
  await expect(section(page, 'Storage').getByText(/^Pack \d$/)).toHaveText(['Pack 1', 'Pack 2']);

  // delete pack 2 (with a confirm), then the next pack is 3
  await page.goto('./#/packs/2');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete pack 2' }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await page.getByRole('link', { name: 'Add packs' }).click();
  await page.getByRole('button', { name: 'Add pack', exact: true }).click();
  await expect(section(page, 'Storage').getByText(/^Pack \d$/)).toHaveText(['Pack 1', 'Pack 3']);

  // retire pack 1: it moves behind Show retired and has no move buttons
  await page.goto('./#/packs/1');
  await page.getByRole('button', { name: 'Retire', exact: true }).click();
  await page.getByRole('button', { name: 'Retire pack 1' }).click();
  await expect(page.getByRole('button', { name: 'Charged', exact: true })).toHaveCount(0);
  await page.goto('./#/packs');
  await expect(section(page, 'Storage').getByText('Pack 1', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show retired (1)' }).click();
  await expect(section(page, 'Retired').getByText('Pack 1', { exact: true })).toBeVisible();
});

test('saving cells and capacity on a pack page returns to Packs', async ({ page }) => {
  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: 'Add pack', exact: true }).click();
  await card(page, 1).getByRole('link').click();
  await page.getByRole('combobox', { name: /^Cells/ }).selectOption('4');
  await page.getByRole('textbox', { name: /^Capacity/ }).fill('1500');
  await page.getByRole('textbox', { name: 'Cycles', exact: true }).fill('37');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await expect(card(page, 1)).toContainText('4S 1500');
  await expect(card(page, 1)).toContainText('37 cycles');
});

test('Packs screens fit a phone with 44px tap targets', async ({ page }) => {
  await addAircraft(page, 'Nazgul', 'FPV');
  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('radio', { name: '4S' }).check();
  await page.getByLabel(/Capacity/).fill('1500');
  await page.getByRole('button', { name: /^Add/ }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  for (const hash of ['#/packs', '#/packs/new', '#/packs/1', '#/more/gear/aircraft/1']) {
    await page.goto(`./${hash}`);
    await expect(h1(page, /./)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    for (const target of await page.getByRole('main').locator('a, button, label:has(input[type=radio]), label:has(input[type=checkbox])').all()) {
      const box = (await target.boundingBox())!;
      expect(box.height, await target.innerText()).toBeGreaterThanOrEqual(44);
      expect(box.width, await target.innerText()).toBeGreaterThanOrEqual(44);
    }
  }
});
