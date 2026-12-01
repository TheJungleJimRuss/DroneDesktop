import { expect, test, type Page } from '@playwright/test';

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

async function tapTargets(locators: ReturnType<Page['locator']>[]) {
  for (const locator of locators) expect((await locator.boundingBox())!.height).toBeGreaterThanOrEqual(44);
}

const card = (page: Page, n: number) => page.getByRole('listitem').filter({ has: page.getByText(`Pack ${n}`, { exact: true }) });

/** An aircraft and two Charged packs, a session at Back field with two quick flights, then End. */
async function twoFlights(page: Page) {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Fly')).toBeVisible();
  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: 'More' }).first().click();
  await page.getByRole('button', { name: 'Add 2 packs' }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  for (const n of [1, 2]) await card(page, n).getByRole('button', { name: /Storage/ }).click();

  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  for (const first of [true, false]) {
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    if (first) await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
    await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
  }
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('region', { name: 'Session summary' }).getByRole('button', { name: 'Done' }).click();
}


test('the flight filter drives the Flights list and Stats', async ({ page }) => {
  await twoFlights(page);

  // Flights: sessions until a filter is on
  await page.getByRole('link', { name: 'Flights', exact: true }).click();
  await expect(page.getByRole('link', { name: /Back field/ })).toContainText('2 flights');
  await tapTargets([page.getByRole('button', { name: 'Filter', exact: true })]);
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filter flights' });
  await sheet.getByRole('button', { name: 'Part 107' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('No flights match this filter.')).toBeVisible();

  // swap the mode part for a spot-name search: a flat list under a date header, each flight linking to its session
  await page.getByRole('button', { name: 'Remove filter: Part 107' }).click();
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await sheet.getByLabel('Search spot names and notes').fill('back');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('status')).toHaveText('2 flights match.');
  const flat = page.getByRole('list').filter({ has: page.getByRole('link', { name: /Nazgul/ }) });
  await expect(flat.getByRole('link')).toHaveCount(2);
  await expect(flat.getByRole('link').first()).toContainText('Back field');
  await noOverflow(page);

  // Stats shows the same filter and the numbers; Show these flights keeps it
  await page.getByRole('link', { name: 'More', exact: true }).click();
  await page.getByRole('link', { name: 'Stats' }).click();
  await expect(h1(page, 'Stats')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove filter: “back”' })).toBeVisible();
  const kinds = page.getByRole('table', { name: 'By aircraft kind' });
  await expect(kinds.getByRole('row', { name: /^Flights 2 2 0/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Crash rate' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Aircraft' }).getByRole('link', { name: /Nazgul/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Packs' }).getByRole('link')).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Spots' }).getByRole('link', { name: /Back field/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Airtime per week/ })).toBeVisible();
  await page.getByRole('button', { name: 'Per month' }).click();
  await expect(page.getByRole('img', { name: /Airtime per month/ })).toBeVisible();
  await tapTargets([page.getByRole('link', { name: 'Show these flights' }), page.getByRole('button', { name: 'Per week' })]);
  await noOverflow(page);
  await page.getByRole('link', { name: 'Show these flights' }).click();
  await expect(h1(page, 'Flights')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('2 flights match.');

  // a flat flight opens its session; clearing returns to sessions
  await flat.getByRole('link').first().click();
  await expect(page.getByRole('link', { name: '← All flights' })).toBeVisible();
  await page.getByRole('link', { name: '← All flights' }).click();
  await page.getByRole('button', { name: 'Clear filter' }).first().click();
  await expect(page.getByRole('link', { name: /Back field/ })).toContainText('2 flights');
});
