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

test('add, edit and delete a flight; split, merge and delete a session', async ({ page }) => {
  await twoFlights(page);

  await page.getByRole('link', { name: 'Flights', exact: true }).click();
  await expect(h1(page, 'Flights')).toBeVisible();
  const rowLink = page.getByRole('link', { name: /Back field/ });
  await expect(rowLink).toContainText('2 flights');
  await noOverflow(page);
  await rowLink.click();

  const flights = page.getByRole('region', { name: 'Flights' });
  await expect(flights.getByRole('listitem')).toHaveCount(2);
  await tapTargets([page.getByRole('button', { name: 'Add flight' }), page.getByRole('button', { name: 'Edit session' })]);

  // Add flight
  await page.getByRole('button', { name: 'Add flight' }).click();
  let sheet = page.getByRole('dialog', { name: 'Add flight' });
  await sheet.getByLabel('Started').fill('00:01');
  await sheet.getByLabel('Ended at').fill('00:09');
  await sheet.getByLabel(/Note/).fill('added later');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(flights.getByRole('listitem')).toHaveCount(3);
  await expect(flights.getByRole('listitem').first()).toContainText('8:00');

  // open it, edit its note
  await flights.getByRole('listitem').first().getByRole('link').click();
  await expect(page.getByText('added later')).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  sheet = page.getByRole('dialog', { name: 'Edit flight' });
  await sheet.getByLabel(/Note/).fill('fixed up');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('fixed up')).toBeVisible();
  await noOverflow(page);

  // Delete flight names what goes
  await page.getByRole('button', { name: 'Delete flight' }).click();
  await expect(page.getByRole('dialog', { name: 'Delete flight' })).toContainText('Pack cycles and charge states stay');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete flight' }).click();
  await expect(flights.getByRole('listitem')).toHaveCount(2);

  // Split at the second flight, then Merge it back
  await page.getByRole('button', { name: 'Split session' }).click();
  await page.getByRole('dialog').getByRole('button').filter({ hasText: 'Nazgul' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Split', exact: true }).click();
  await expect(flights.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('link', { name: '← All flights' }).click();
  await expect(page.getByRole('link', { name: /Back field/ })).toHaveCount(2);

  await page.getByRole('link', { name: /Back field/ }).first().click();
  await page.getByRole('button', { name: 'Merge with another' }).click();
  const merge = page.getByRole('dialog', { name: 'Merge sessions' });
  await expect(merge).toBeVisible();
  await merge.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(flights.getByRole('listitem')).toHaveCount(2);

  // Delete session names what goes
  await page.getByRole('button', { name: 'Delete session' }).click();
  await expect(page.getByRole('dialog', { name: 'Delete session' })).toContainText('2 flights');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete session' }).click();
  await expect(h1(page, 'Flights')).toBeVisible();
  await expect(page.getByText('No sessions yet')).toBeVisible();
});

test('Fly can add a flight to the running session', async ({ page }) => {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Fly')).toBeVisible();
  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: 'Add pack' }).click();
  await card(page, 1).getByRole('button', { name: /Storage/ }).click();
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();

  await page.getByRole('button', { name: 'Add a flight' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add flight' });
  await sheet.getByLabel('Started').fill('00:01');
  await sheet.getByRole('radio', { name: 'Duration' }).check();
  await sheet.getByLabel('Minutes').fill('5');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('region', { name: "This session's flights" }).getByRole('listitem')).toHaveCount(1);
  await noOverflow(page);
});
