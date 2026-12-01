import { expect, test, type Page } from '@playwright/test';

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));

const card = (page: Page, n: number) => page.getByRole('listitem').filter({ has: page.getByText(`Pack ${n}`, { exact: true }) });

/** An aircraft from Fly's first-run link, then `count` Charged packs that fit it. */
async function firstAircraftAndPacks(page: Page, count: number) {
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

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test('first aircraft, add packs, session, Start, Stop, End', async ({ page }) => {
  await firstAircraftAndPacks(page, 2);

  // session setup: location is denied here, so a new spot is created; Recreational, nothing else to fill in
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await expect(setup.getByText('Recreational session')).toBeVisible();
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();

  // one-tap Start: last/first aircraft and the least recently flown Charged pack are suggested
  const start = page.getByRole('region', { name: 'Start a flight' });
  await expect(start.getByRole('button', { name: /Aircraft\s*Nazgul/ })).toBeVisible();
  await expect(start.getByRole('button', { name: /Pack\s*Pack 1/ })).toBeVisible();
  await noOverflow(page);
  const startBox = (await start.getByRole('button', { name: 'Start', exact: true }).boundingBox())!;
  await start.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();

  const running = page.getByRole('region', { name: 'Running flight' });
  await expect(running.getByRole('timer')).toBeVisible();
  await expect(running).toContainText(/Aircraft\s*Nazgul\s*Pack\s*Pack 1/);
  // Stop takes Start's place exactly
  const runningStop = (await running.getByRole('button', { name: 'Stop', exact: true }).boundingBox())!;
  expect([runningStop.x, runningStop.y, runningStop.width, runningStop.height]).toEqual([startBox.x, startBox.y, startBox.width, startBox.height]);
  await noOverflow(page);

  // other tabs show the Wine bar with the timer and Stop
  await page.getByRole('link', { name: 'Packs' }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  const bar = page.getByRole('region', { name: 'Running flight' });
  await expect(bar).toContainText('Pack 1');
  const stopBox = await bar.getByRole('button', { name: 'Stop' }).boundingBox();
  expect(stopBox!.height).toBeGreaterThanOrEqual(44);
  await noOverflow(page);
  await bar.getByRole('link').click();

  // a reload while the flight runs restores it from the stored start time
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
  await page.reload();
  await expect(h1(page, 'Fly')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Running flight' })).toContainText(/Aircraft\s*Nazgul\s*Pack\s*Pack 1/);

  // Stop: crash flag and a note; the pack goes to Used
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('checkbox', { name: 'Crashed' }).check();
  await sheet.getByLabel('Note').fill('clipped a branch');
  await sheet.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(sheet).toBeHidden();
  const flights = page.getByRole('region', { name: "This session's flights" });
  await expect(flights.getByRole('listitem')).toHaveCount(1);
  await expect(flights).toContainText('Pack 1 · Nazgul');
  await expect(flights).toContainText('Crash');
  await expect(flights).toContainText('clipped a branch');

  // the next suggestion is the other Charged pack, never Pack 1 (now Used)
  await expect(page.getByRole('button', { name: /Pack\s*Pack 2/ })).toBeVisible();
  await page.getByRole('link', { name: 'Packs' }).click();
  await expect(page.getByRole('region', { name: 'Used' }).getByText('Pack 1', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Fly' }).click();

  // the picker lists fitting packs, Charged first
  await page.getByRole('button', { name: /Pack\s*Pack 2/ }).click();
  await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(2);
  await page.getByRole('dialog').getByRole('button', { name: /Pack 1/ }).click();
  // Pack 1 is Used: a light warning, never a block, and no cycle
  await expect(page.getByText(/This pack is Used/)).toBeVisible();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();

  // End with a flight running: its Stop sheet first, then the session ends
  await page.getByRole('button', { name: 'End session' }).click();
  const endSheet = page.getByRole('dialog');
  await expect(endSheet.getByLabel('Ended at')).toBeVisible();
  await endSheet.getByRole('button', { name: 'Stop and end' }).click();

  // the summary shows on Fly until Done
  const summary = page.getByRole('region', { name: 'Session summary' });
  await expect(summary.getByRole('heading', { name: 'Session at Back field' })).toBeVisible();
  await expect(summary.getByText('Flights', { exact: true })).toBeVisible();
  await expect(summary).toContainText('clipped a branch');
  await expect(summary).toContainText('Pack 1');
  await expect(summary).toContainText('Nazgul');
  await noOverflow(page);
  await page.reload(); // still there after a reload
  await expect(summary).toBeVisible();
  const done = summary.getByRole('button', { name: 'Done' });
  expect((await done.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await done.click();

  // back to start-session, with a same-day Resume offer
  await expect(page.getByRole('region', { name: 'Session setup' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume Back field session' })).toBeVisible();
  await noOverflow(page);
  await page.getByRole('button', { name: 'Resume Back field session' }).click();
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();
});

test('the app launches on Today with no session and on Fly while one runs', async ({ page }) => {
  await page.goto('./');
  await expect(h1(page, 'Today')).toBeVisible();
  await firstAircraftAndPacks(page, 1);
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();
  await page.goto('about:blank'); // a cold launch has no hash
  await page.goto('./');
  await expect(h1(page, 'Fly')).toBeVisible();
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.goto('about:blank');
  await page.goto('./');
  await expect(h1(page, 'Today')).toBeVisible();
});

test('a pack that does not fit offers "Fits from now on"; the nearest spot is marked when location is allowed', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 40.0, longitude: -74.0 });
  await firstAircraftAndPacks(page, 1);
  // a second pack that fits nothing
  await page.goto('./#/packs/new');
  await page.getByRole('checkbox', { name: 'Nazgul' }).uncheck();
  await page.getByRole('button', { name: 'Add pack' }).click();
  await card(page, 2).getByRole('button', { name: /Storage/ }).click();

  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Pier');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('button', { name: 'Done' }).click();

  // back at setup: the saved spot is the nearest, with the location we allowed
  await expect(page.getByRole('button', { name: /Pier\s*Nearest/ })).toBeVisible();
  await page.getByRole('button', { name: /Pier\s*Nearest/ }).click();

  await page.getByRole('button', { name: /Pack\s*Pack 1/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Pack 2/ }).click();
  await expect(page.getByText(/isn't marked as fitting Nazgul/)).toBeVisible();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
  await page.getByRole('button', { name: 'Fits Nazgul from now on' }).click();
  await expect(page.getByText(/isn't marked as fitting/)).toBeHidden();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByRole('region', { name: "This session's flights" }).getByRole('listitem')).toHaveCount(1);
});
