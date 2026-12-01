import { expect, test, type Page } from '@playwright/test';

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  // force the download path: no save picker, no Web Share
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined });
    Object.defineProperty(navigator, 'share', { value: undefined });
  });
});
test.afterEach(() => expect(errors).toEqual([]));

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test('back up, clear the data, restore: the data is identical', async ({ page }, testInfo) => {
  // first run: Today offers restore
  await page.goto('./#/today');
  await expect(page.getByText('Starting fresh?')).toBeVisible();

  await page.goto('./#/more/gear/new-aircraft');
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Aircraft & gear')).toBeVisible();
  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: /^Add pack/ }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await page.goto('./#/today');
  await expect(page.getByText('Starting fresh?')).toHaveCount(0);

  // Back up (download path)
  await page.goto('./#/more/backup');
  await expect(h1(page, 'Backup')).toBeVisible();
  await expect(page.getByText('Last backup: never')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export flights' })).toBeDisabled();
  await noOverflow(page);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^drone-logbook-\d{4}-\d{2}-\d{2}\.txt$/);
  const file = testInfo.outputPath('backup.txt');
  await download.saveAs(file);
  await expect(page.getByText('Check your Downloads folder')).toBeVisible();
  await expect(page.getByText('Last backup: never')).toHaveCount(0);

  // clear every record straight in IndexedDB, then reload
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('drone-logbook');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const idb = open.result;
          const names = Array.from(idb.objectStoreNames).filter((n) => n !== 'settings');
          const tx = idb.transaction(names, 'readwrite');
          names.forEach((n) => tx.objectStore(n).clear());
          tx.oncomplete = () => (idb.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.goto('./#/today');
  await page.reload();
  await expect(page.getByText('Starting fresh?')).toBeVisible();
  await page.goto('./#/more/gear');
  await expect(page.getByText('Nothing here yet')).toBeVisible();

  // a broken file is refused with nothing changed
  await page.goto('./#/more/backup');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toContainText("isn't a DroneDesktop backup");

  // restore
  await page.locator('input[type=file]').setInputFiles(file);
  const sheet = page.getByRole('dialog', { name: 'Replace everything?' });
  await expect(sheet).toContainText('File: 0 flights');
  await sheet.getByRole('button', { name: 'Replace everything' }).click();
  await expect(h1(page, 'Backup')).toBeVisible();

  await page.goto('./#/more/gear');
  await expect(page.getByText('Nazgul')).toBeVisible();
  await page.goto('./#/packs');
  await expect(page.getByText('Pack 1', { exact: true })).toBeVisible();
  await page.goto('./#/today');
  await expect(page.getByText('Starting fresh?')).toHaveCount(0);
});
