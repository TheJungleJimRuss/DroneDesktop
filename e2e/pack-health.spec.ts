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

/** The first aircraft (FPV), then `count` packs charged and fitting it. */
async function aircraftAndPacks(page: Page, count: number) {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Fly')).toBeVisible();

  await page.goto('./#/packs/new');
  for (let i = 1; i < count; i++) await page.getByRole('button', { name: 'More' }).first().click();
  await page.getByRole('button', { name: count === 1 ? 'Add pack' : `Add ${count} packs` }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  for (let n = 1; n <= count; n++) await card(page, n).getByRole('button', { name: /Storage/ }).click();
  await expect(page.getByRole('region', { name: 'Charged' }).getByRole('listitem')).toHaveCount(count);
}

test('Pack puffed at Stop flags the pack, Today asks Retire?, and OK again clears it', async ({ page }) => {
  await aircraftAndPacks(page, 2);

  // a session and a first flight on Pack 1
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();

  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await tapTargets([sheet.locator('label').filter({ hasText: 'Pack puffed' })]);
  await sheet.getByRole('checkbox', { name: 'Pack puffed' }).check();
  await sheet.getByRole('button', { name: 'Stop', exact: true }).click();

  // Start's suggestion moves to the clean pack; picking the flagged one only warns
  const ready = page.getByRole('region', { name: 'Start a flight' });
  await expect(ready.getByText('Pack 2', { exact: true })).toBeVisible();
  await ready.getByRole('button', { name: /Pack/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /Pack 1/ }).click();
  await expect(ready.getByText(/flagged puffed/)).toBeVisible();
  await expect(ready.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
  await noOverflow(page);

  // Today: a quiet Retire? line for Pack 1
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  const attention = page.getByRole('region', { name: 'Needs attention' });
  await expect(attention.getByRole('listitem')).toHaveCount(1);
  await expect(attention.getByRole('listitem')).toContainText('Retire? Pack 1');
  await expect(attention.getByRole('listitem')).toContainText('Flagged puffed');
  await expect(attention.getByRole('button', { name: /Keep flying/ })).toHaveCount(0); // a flag has no Keep flying
  await tapTargets([attention.getByRole('link', { name: 'Open pack 1' })]);
  await noOverflow(page);

  // the badges on the card
  await page.getByRole('link', { name: 'Packs', exact: true }).click();
  await expect(card(page, 1)).toContainText('Flagged puffed');
  await expect(card(page, 1)).toContainText('Retire?');
  await expect(card(page, 2)).not.toContainText('Retire?');

  // the pack page: Retire? and the timeline; answer with OK again
  await card(page, 1).getByRole('link').click();
  await expect(h1(page, 'Pack 1')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Retire?' })).toBeVisible();
  const notes = page.getByRole('region', { name: 'Notes' });
  await expect(notes.getByRole('listitem')).toHaveCount(1);
  await expect(notes.getByRole('listitem')).toContainText('Puffed');
  await notes.getByRole('button', { name: 'Add note' }).click();
  const add = page.getByRole('dialog', { name: 'Add note' });
  await tapTargets([add.locator('label').filter({ hasText: 'OK again' })]);
  await add.getByRole('radio', { name: 'OK again' }).check();
  await add.getByLabel(/Note/).fill('Checked, just warm');
  await add.getByRole('button', { name: 'Save' }).click();
  await expect(notes.getByRole('listitem')).toHaveCount(2);
  await expect(notes.getByRole('listitem').first()).toContainText('OK again');
  await expect(notes.getByRole('listitem').first()).toContainText('Checked, just warm');
  await expect(page.getByRole('heading', { name: 'Retire?' })).toHaveCount(0);

  // edit and delete
  await notes.getByRole('button', { name: /Edit OK again note/ }).click();
  const edit = page.getByRole('dialog', { name: 'Edit note' });
  await edit.getByRole('radio', { name: 'Other' }).check();
  await edit.getByLabel(/Note/).fill('Rebalanced');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(notes.getByRole('listitem').first()).toContainText('Rebalanced');
  await notes.getByRole('button', { name: /Edit Other note/ }).click();
  await page.getByRole('dialog', { name: 'Edit note' }).getByRole('button', { name: 'Delete note' }).click();
  await expect(notes.getByRole('listitem')).toHaveCount(1);
  // with the OK again gone, Puffed is unanswered again
  await expect(page.getByRole('heading', { name: 'Retire?' })).toBeVisible();
  await noOverflow(page);

  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(attention.getByRole('listitem')).toHaveCount(1);
});

test('packs left Charged 3+ days earn a quiet line that opens the packs behind it', async ({ page }) => {
  await page.clock.install({ time: new Date() });
  await aircraftAndPacks(page, 3);
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Needs attention' }).getByText('Nothing needs attention.')).toBeVisible();

  await page.clock.setSystemTime(new Date(Date.now() + 4 * 86_400_000));
  await page.getByRole('link', { name: 'Packs', exact: true }).click();
  await expect(card(page, 1)).toContainText('Charged 3+ days');
  await page.getByRole('link', { name: 'Today', exact: true }).click();

  const line = page.getByRole('region', { name: 'Needs attention' }).getByRole('link', { name: /3 packs charged 3\+ days/ });
  await expect(line).toContainText('Store them.');
  await tapTargets([line]);
  await noOverflow(page);
  await line.click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await expect(page.getByText('3 packs charged 3+ days')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(3);

  // storing one takes it off the line
  await card(page, 1).getByRole('button', { name: /Charged/ }).click(); // Charged -> Used
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('link', { name: 'Show all packs' }).click();
  await expect(page.getByRole('region', { name: 'Used' }).getByRole('listitem')).toHaveCount(1);
  await noOverflow(page);
});
