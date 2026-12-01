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

/** An aircraft, a charged pack that fits it, a session, and one crashed flight. */
async function crashedFlight(page: Page) {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Fly')).toBeVisible();

  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: 'Add pack' }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await page.getByRole('listitem').filter({ has: page.getByText('Pack 1', { exact: true }) }).getByRole('button', { name: /Storage/ }).click();

  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('checkbox', { name: 'Crashed' }).check();
  await sheet.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('region', { name: 'Session summary' }).getByRole('button', { name: 'Done' }).click();
}

/** Adds `count` finished flights of aircraft 1 straight into IndexedDB (a real session would take 25 Starts). */
async function seedFlights(page: Page, count: number) {
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('drone-logbook');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const idb = open.result;
          const tx = idb.transaction(['aircraft', 'flights'], 'readwrite');
          tx.objectStore('aircraft').get(1).onsuccess = (found) => {
            // just after the aircraft was added, so every one counts toward its inspection
            const base = Date.parse((found.target as IDBRequest).result.addedAt) + 1;
            for (let i = 0; i < n; i++) {
              tx.objectStore('flights').add({
                aircraftId: 1,
                packId: 1,
                sessionId: 1,
                startedAt: new Date(base + i).toISOString(),
                endedAt: new Date(base + i + 1).toISOString(),
                crash: false,
                note: '',
                startedOn: 'charged',
              });
            }
          };
          tx.oncomplete = () => (idb.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    count,
  );
}

test('Log repair clears the crash check; an entry can be edited and deleted', async ({ page }) => {
  await crashedFlight(page);

  await page.goto('./#/today');
  const attention = page.getByRole('region', { name: 'Needs attention' });
  await expect(attention.getByRole('button', { name: "Checked, it's fine: Nazgul" })).toBeVisible();

  await page.goto('./#/more/gear');
  await page.getByRole('link', { name: /Nazgul/ }).click();
  await expect(h1(page, 'Nazgul')).toBeVisible();
  await expect(page.getByLabel('Totals')).toContainText('Flights');

  // the crashed flight sits in the timeline
  const timeline = page.getByRole('region', { name: 'Maintenance' });
  await expect(timeline.getByText('Crash', { exact: true })).toBeVisible();
  await tapTargets([page.getByRole('button', { name: 'Add entry' }), timeline.getByRole('button', { name: /Log repair/ })]);

  await timeline.getByRole('button', { name: /Log repair/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Log repair' });
  await expect(sheet.getByRole('radio', { name: 'Repair' })).toBeChecked();
  await tapTargets([sheet.locator('label').filter({ hasText: 'Part swap' }), sheet.getByRole('button', { name: 'Save' })]);
  await sheet.getByLabel('Note').fill('New front arm');
  await sheet.getByLabel('Parts').fill('1x arm');
  await sheet.getByRole('button', { name: 'Save' }).click();

  // the crash shows its entry and the aircraft's check is gone
  await expect(timeline.getByText('Repair: New front arm')).toBeVisible();
  await expect(timeline.getByText('Parts: 1x arm')).toBeVisible();
  await noOverflow(page);
  await page.goto('./#/today');
  await expect(page.getByRole('region', { name: 'Needs attention' }).getByRole('button', { name: "Checked, it's fine: Nazgul" })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Needs attention' }).getByRole('button', { name: 'Looks fine: pack 1' })).toBeVisible();

  // editing, then deleting with a confirm, brings the crash check back
  await page.goto('./#/more/gear');
  await page.getByRole('link', { name: /Nazgul/ }).click();
  await page.getByRole('button', { name: /Edit Repair/ }).click();
  const edit = page.getByRole('dialog', { name: 'Edit entry' });
  await edit.getByLabel('Note').fill('New rear arm');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(timeline.getByText('New rear arm').first()).toBeVisible();
  await page.getByRole('button', { name: /Edit Repair/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete entry' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete the entry' }).click();
  await expect(timeline.getByText('New rear arm')).toHaveCount(0);
  await page.goto('./#/today');
  await expect(page.getByRole('region', { name: 'Needs attention' }).getByRole('button', { name: "Checked, it's fine: Nazgul" })).toBeVisible();
});

test('Inspection due after 25 flights, reset by an Inspection entry, restored by deleting it', async ({ page }) => {
  await crashedFlight(page);
  await seedFlights(page, 24); // 25 flights with the crashed one
  await page.goto('./#/today');
  await page.reload();
  const attention = page.getByRole('region', { name: 'Needs attention' });
  await expect(attention.getByText('Inspection due · Nazgul')).toBeVisible();
  await expect(attention.getByText('25 flights since the last one')).toBeVisible();

  await attention.getByRole('link', { name: 'Open Nazgul' }).click();
  await expect(h1(page, 'Nazgul')).toBeVisible();
  const totals = page.getByLabel('Totals');
  await expect(totals).toContainText('Since inspection');
  await expect(totals).toContainText('25');

  await page.getByRole('button', { name: 'Add entry' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add entry' });
  await sheet.getByRole('radio', { name: 'Inspection' }).check();
  await sheet.getByLabel('Note').fill('Frame and motors fine');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(totals.locator('div').filter({ hasText: 'Since inspection' }).locator('dd')).toHaveText('0');
  await expect(page.getByText(/Inspection due ·/)).toHaveCount(0);

  await page.goto('./#/today');
  await expect(page.getByRole('region', { name: 'Needs attention' }).getByText('Inspection due')).toHaveCount(0);

  // deleting the Inspection restores the count
  await page.goto('./#/more/gear');
  await page.getByRole('link', { name: /Nazgul/ }).click();
  await page.getByRole('button', { name: /Edit Inspection/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete entry' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete the entry' }).click();
  await expect(page.getByLabel('Totals').locator('div').filter({ hasText: 'Since inspection' }).locator('dd')).toHaveText('25');
  await expect(page.getByText(/Inspection due ·/)).toBeVisible();
  await noOverflow(page);
});

test('gear has entries only', async ({ page }) => {
  await page.goto('./#/more/gear/new-gear');
  await page.getByLabel('Name').fill('Radio');
  await page.getByRole('radio', { name: 'Radio', exact: true }).check();
  await page.getByRole('button', { name: 'Add gear' }).click();
  await page.getByRole('link', { name: /Radio/ }).click();
  await expect(h1(page, 'Radio')).toBeVisible();
  await expect(page.getByLabel('Totals')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add entry' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add entry' });
  await sheet.getByRole('radio', { name: 'Firmware' }).check();
  await sheet.getByLabel('Note').fill('EdgeTX 2.10');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('region', { name: 'Maintenance' }).getByText('EdgeTX 2.10')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Maintenance' }).getByText('Crash', { exact: true })).toHaveCount(0);
  await noOverflow(page);
});
