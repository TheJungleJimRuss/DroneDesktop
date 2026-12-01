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

/** A local date `days` from today, as the date inputs want it. */
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-CA'); // YYYY-MM-DD in the local zone

async function addAircraft(page: Page) {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Fly')).toBeVisible();
}

async function startSession(page: Page, mode: 'recreational' | 'part107') {
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  if (mode === 'part107') await setup.getByRole('radio', { name: 'Part 107' }).check();
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();
}

test('papers, registration and Remote ID: marks at Start, fixes, the card and expiry lines', async ({ page }) => {
  await addAircraft(page);

  // a Part 107 session with nothing set: two quiet marks, each with a Fix, and Start is still allowed
  await startSession(page, 'part107');
  const ready = page.getByRole('region', { name: 'Start a flight' });
  await expect(ready.getByText('No aircraft registration.')).toBeVisible();
  await expect(ready.getByText('No Remote ID method.')).toBeVisible();
  await expect(ready.getByRole('button', { name: 'Start', exact: true })).toBeDisabled(); // no pack yet, as before this ticket
  await noOverflow(page);

  // the Papers card for this mode shows "Not set" for what is missing
  await ready.getByRole('button', { name: 'Papers' }).click();
  const card = page.getByRole('dialog', { name: 'Papers card' });
  await expect(card.getByText('Part 107 certificate')).toBeVisible();
  await expect(card.getByText('Not set').first()).toBeVisible();
  const box = (await card.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(375);
  expect(box.height).toBeGreaterThanOrEqual(800);
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);

  // fix the aircraft from the mark: registration (expiring in 10 days) and Remote ID Standard
  await ready.getByText('No aircraft registration.').getByRole('link', { name: 'Fix' }).click();
  await expect(page.getByRole('region', { name: 'Registration and Remote ID' })).toBeVisible();
  const section = page.getByRole('region', { name: 'Registration and Remote ID' });
  await section.getByLabel(/Aircraft registration/).fill('FA12345678');
  await section.getByLabel('Registration expires').fill(inDays(10));
  await section.getByRole('button', { name: 'Update registration' }).click();
  await expect(section.getByRole('status')).toHaveText('Registration saved.');
  await section.getByRole('radio', { name: 'Standard' }).check();
  await expect(section.getByRole('status')).toHaveText('Remote ID saved.');
  await noOverflow(page);

  // the marks are gone at Start
  await page.goto('./#/fly');
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();
  await expect(page.getByText('No aircraft registration.')).toHaveCount(0);
  await expect(page.getByText('No Remote ID method.')).toHaveCount(0);

  // Today shows the expiry line
  await page.goto('./#/today');
  const attention = page.getByRole('region', { name: 'Needs attention' });
  await expect(attention.getByText('Aircraft registration · Nazgul')).toBeVisible();
  await expect(attention.getByText(/10 days left/)).toBeVisible();
});

test('Papers page under More saves papers, and the card shows them for each mode', async ({ page }) => {
  await addAircraft(page);
  await page.goto('./#/more');
  await page.getByRole('link', { name: 'Papers' }).click();
  await expect(h1(page, 'Papers')).toBeVisible();

  await page.getByLabel('Name', { exact: true }).fill('Alex Pilot');
  await page.getByLabel('Registration number').fill('FA99');
  await page.getByLabel('Expires').fill(inDays(-1));
  await page.getByRole('checkbox', { name: 'Passed' }).check();
  await page.getByLabel('Recurrent training due').fill(inDays(400));
  await page.getByRole('button', { name: 'Save papers' }).click();
  await expect(page.getByRole('status')).toHaveText('Papers saved.');
  await noOverflow(page);
  for (const control of [page.getByRole('button', { name: 'Save papers' }), page.getByRole('checkbox', { name: 'Passed' }), page.getByLabel('Name', { exact: true })]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(28);
  }
  expect((await page.getByRole('button', { name: 'Save papers' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);

  // an expired pilot registration is an Expired line on Today
  await page.goto('./#/today');
  await expect(page.getByRole('region', { name: 'Needs attention' }).getByText(/Expired/)).toBeVisible();

  // the card from the Papers page
  await page.goto('./#/more/papers');
  await page.getByRole('button', { name: 'Show Papers card' }).click();
  const card = page.getByRole('dialog', { name: 'Papers card' });
  await expect(card.getByText('Alex Pilot')).toBeVisible();
  await expect(card.getByText('FA99')).toBeVisible();
  await expect(card.getByText('Passed')).toBeVisible();
  await expect(card.getByText(/Expired/).first()).toBeVisible();
  await card.getByRole('button', { name: 'Close' }).click();
});
