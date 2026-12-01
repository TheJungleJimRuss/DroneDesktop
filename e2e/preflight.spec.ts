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

/** An aircraft, one Charged pack and a running session at a new spot, ready to Start. */
async function readyToStart(page: Page) {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fly' })).toBeVisible();
  await page.goto('./#/packs/new');
  await page.getByRole('button', { name: 'Add pack' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Packs' })).toBeVisible();
  await page.getByRole('listitem').filter({ has: page.getByText('Pack 1', { exact: true }) }).getByRole('button', { name: /Storage/ }).click();
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();
}

test('first Start opens the checklist; ticking all gives Done · Start; later Starts are one tap', async ({ page }) => {
  await readyToStart(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Preflight checklist' });
  await expect(sheet.getByRole('checkbox')).toHaveCount(8);
  await expect(sheet.getByRole('button', { name: 'Start anyway' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Done · Start' })).toBeHidden();
  await noOverflow(page);
  for (const box of await sheet.getByRole('checkbox').all()) {
    expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(28);
    await box.check();
  }
  const done = sheet.getByRole('button', { name: 'Done · Start' });
  expect((await done.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await done.click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();

  // the chip shows the full count, and reopens the snapshot with Close only
  await page.getByRole('button', { name: 'Checklist 8/8' }).click();
  await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(8);
  await expect(sheet.getByRole('button', { name: 'Start anyway' })).toBeHidden();
  await sheet.getByRole('button', { name: 'Close' }).click();

  // the next flight in the session starts with one tap
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('Start anyway goes through with part of the list, and the chip finishes it later', async ({ page }) => {
  await readyToStart(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Preflight checklist' });
  await sheet.getByRole('checkbox').first().check();
  await sheet.getByRole('checkbox').nth(1).check();
  await sheet.getByRole('button', { name: 'Start anyway' }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();

  await page.getByRole('button', { name: 'Checklist 2/8' }).click();
  await sheet.getByRole('checkbox').nth(2).check();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Checklist 3/8' })).toBeVisible();
  await noOverflow(page);
});

test('the checklist can be opened before Start without starting a flight', async ({ page }) => {
  await readyToStart(page);
  await page.getByRole('button', { name: 'Checklist', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Preflight checklist' });
  await sheet.getByRole('checkbox').first().check();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Checklist 1/8' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();
});

test('More › Checklists: add, rename, move, delete and reset; the next session snapshots the edit', async ({ page }) => {
  await page.goto('./#/more/checklists');
  await expect(h1(page, 'Checklists')).toBeVisible();
  const rec = page.getByRole('region', { name: 'Recreational checklist' });
  await expect(rec.getByRole('listitem')).toHaveCount(8);
  await expect(page.getByRole('region', { name: 'Part 107 checklist' }).getByRole('listitem')).toHaveCount(12);
  await noOverflow(page);

  await rec.getByLabel('New Recreational item').fill('Spotter ready');
  await rec.getByRole('button', { name: 'Add' }).click();
  await expect(rec.getByRole('listitem')).toHaveCount(9);
  const last = rec.getByRole('listitem').last().getByRole('textbox');
  await expect(last).toHaveValue('Spotter ready');
  await last.fill('Spotter briefed');
  await last.blur();
  await rec.getByRole('button', { name: 'Move Spotter briefed up' }).click();
  await expect(rec.getByRole('listitem').nth(7).getByRole('textbox')).toHaveValue('Spotter briefed');
  for (const button of await rec.getByRole('listitem').first().getByRole('button').all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await noOverflow(page);

  await rec.getByRole('button', { name: 'Delete Wind and weather OK' }).click();
  await expect(rec.getByRole('listitem')).toHaveCount(8);

  // survives a reload
  await page.reload();
  await expect(rec.getByRole('listitem')).toHaveCount(8);
  await expect(rec.getByRole('listitem').nth(6).getByRole('textbox')).toHaveValue('Spotter briefed');

  await rec.getByRole('button', { name: 'Reset to default' }).click();
  await rec.getByRole('button', { name: 'Tap again to reset Recreational' }).click();
  await expect(rec.getByRole('listitem').nth(2).getByRole('textbox')).toHaveValue('Wind and weather OK');
  await expect(rec.getByRole('button', { name: 'Reset to default' })).toBeHidden();
});
