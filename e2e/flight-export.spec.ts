import { readFile } from 'node:fs/promises';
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

const card = (page: Page, n: number) => page.getByRole('listitem').filter({ has: page.getByText(`Pack ${n}`, { exact: true }) });

test('export flights as a CSV: range and mode, then the download', async ({ page }, testInfo) => {
  // an aircraft, a pack and one finished Recreational flight
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Fly')).toBeVisible();
  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: /^Add pack/ }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await card(page, 1).getByRole('button', { name: /Storage/ }).click();
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('region', { name: 'Session summary' }).getByRole('button', { name: 'Done' }).click();

  await page.goto('./#/more/backup');
  await expect(h1(page, 'Backup')).toBeVisible();
  await page.getByRole('button', { name: 'Export flights' }).click();
  const sheet = page.getByRole('dialog', { name: 'Export flights' });
  await noOverflow(page);
  for (const control of [sheet.getByRole('button', { name: 'Export CSV' }), sheet.getByRole('button', { name: 'Cancel' }), sheet.getByLabel(/^From/), sheet.getByLabel(/^To/)]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }

  // Part 107 has no flights: nothing is saved
  await sheet.getByRole('radio', { name: 'Part 107' }).check();
  await sheet.getByRole('button', { name: 'Export CSV' }).click();
  await expect(sheet.getByRole('alert')).toContainText('No flights match');

  // all flights: a .csv download that is not a backup
  await sheet.getByRole('radio', { name: 'All' }).check();
  const downloading = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^drone-logbook-flights-\d{4}-\d{2}-\d{2}\.csv$/);
  const file = testInfo.outputPath('flights.csv');
  await download.saveAs(file);
  const text = await readFile(file, 'utf8');
  const lines = text.replace(/^﻿/, '').trimEnd().split('\r\n');
  expect(lines).toHaveLength(2);
  expect(lines[0]).toBe('Date,Spot,Mode,Aircraft,Pack,Start,Stop,Duration,Crash,Note,Checklist,Registration,Authorization,Purpose or client,Remote ID,Weather');
  expect(lines[1]).toContain(',Back field,Recreational,Nazgul,1,');
  await expect(page.getByText('Check your Downloads folder')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Last backup: never')).toBeVisible();
  await noOverflow(page);
});
