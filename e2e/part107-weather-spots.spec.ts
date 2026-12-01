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

async function firstAircraft(page: Page) {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Fly')).toBeVisible();

  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: 'Add pack' }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await page.getByRole('button', { name: /Storage/ }).first().click();
  await expect(page.getByRole('region', { name: 'Charged' }).getByRole('listitem')).toHaveCount(1);
}

test('Part 107 session with weather, minimums note, later weather and the Spots page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await firstAircraft(page);

  // a spot to fly from, with a METAR station, via the Spots page after a first session ends
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();

  // Recreational without weather still says so, and offers adding it
  await expect(page.getByText('Weather not recorded')).toBeVisible();
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('region', { name: 'Session summary' }).getByRole('button', { name: 'Done' }).click();
  await expect(setup).toBeVisible();

  // Spots page: edit name, station and FRIA
  await page.getByRole('link', { name: 'More' }).click();
  await page.getByRole('link', { name: 'Spots' }).click();
  await expect(h1(page, 'Spots')).toBeVisible();
  await page.getByRole('link', { name: /Back field/ }).click();
  await page.getByLabel('Name').fill('Back forty');
  await page.getByLabel(/METAR station/).fill('kaus');
  await page.getByRole('checkbox', { name: /FRIA/ }).check();
  // its only session had no flights, so it doesn't count and the spot can still go
  await expect(page.getByText('No sessions yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  await noOverflow(page);
  await page.getByRole('button', { name: 'Save spot' }).click();
  await expect(h1(page, 'Spots')).toBeVisible();
  await expect(page.getByRole('link', { name: /Back forty/ })).toContainText('KAUS · FRIA');

  // setup shows the aviationweather.gov link for the station, then a Part 107 session with weather
  await page.getByRole('link', { name: 'Fly' }).click();
  const link = page.getByRole('link', { name: /METAR for KAUS/ });
  await expect(link).toHaveAttribute('href', /aviationweather\.gov.*KAUS/);
  await expect(link).toHaveAttribute('rel', /noopener/);
  await page.getByRole('radio', { name: 'Part 107' }).check();
  await page.getByLabel(/Airspace/).fill('LAANC 200 ft');
  await page.getByLabel(/Purpose or client/).fill('Roof survey');
  const weather = page.getByRole('group', { name: 'Visibility' });
  await weather.getByRole('button', { name: 'Under 3 SM' }).click();
  await expect(page.getByText('Below 107.51 minimums')).toBeVisible();
  await page.getByRole('group', { name: 'Wind' }).getByRole('button', { name: /Light/ }).click();
  await page.getByRole('button', { name: 'Gusty' }).click();
  await noOverflow(page);
  await page.getByRole('button', { name: 'Back forty', exact: true }).click();

  // Fly shows the details and the check with its quiet note; nothing is blocked
  const info = page.getByRole('region', { name: 'Session details' });
  await expect(info).toContainText('Authorization: LAANC 200 ft');
  await expect(info).toContainText('Purpose: Roof survey');
  await expect(info).toContainText('Light wind, gusty · Under 3 SM');
  await expect(info.getByText('Below 107.51 minimums')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
  await noOverflow(page);

  // Weather changed adds a later check
  await info.getByRole('button', { name: 'Weather changed' }).click();
  const sheet = page.getByRole('dialog', { name: 'Weather changed' });
  await sheet.getByRole('group', { name: 'Clouds' }).getByRole('button', { name: 'Clear' }).click();
  await sheet.getByRole('group', { name: 'Visibility' }).getByRole('button', { name: '3 SM or more' }).click();
  await noOverflow(page);
  await sheet.getByRole('button', { name: 'Save weather' }).click();
  await expect(info.getByRole('listitem')).toHaveCount(2);
  await expect(info.getByText('Below 107.51 minimums')).toHaveCount(1);

  // the session ran at a spot, so it survives a reload and the spot cannot be deleted
  await page.reload();
  await expect(page.getByRole('region', { name: 'Session details' }).getByRole('listitem')).toHaveCount(2);
});

test('a spot whose only session was started by mistake can be deleted', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await firstAircraft(page);
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Oops field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('region', { name: 'Session summary' }).getByRole('button', { name: 'Done' }).click();

  await page.goto('./#/more/spots');
  await page.getByRole('link', { name: /Oops field/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('group', { name: 'Confirm delete' }).getByRole('button', { name: 'Delete Oops field' }).click();
  await expect(h1(page, 'Spots')).toBeVisible();
  await expect(page.getByText('No spots yet.')).toBeVisible();
});
