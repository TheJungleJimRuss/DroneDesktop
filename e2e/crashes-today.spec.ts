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

/** The first aircraft (FPV) from Fly's first-run link, then `count` packs charged and fitting it. */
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

/** A session at Back field (Part 107 when asked), through the first Start with the checklist skipped. */
async function startSession(page: Page, mode: 'recreational' | 'part107') {
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  if (mode === 'part107') await setup.getByRole('radio', { name: 'Part 107' }).check();
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await expect(page.getByRole('region', { name: 'Start a flight' })).toBeVisible();
}

async function start(page: Page, firstOfSession: boolean) {
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  if (firstOfSession) await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
}

test('a crash puts quiet checks on the aircraft and pack; Start shows them and they clear', async ({ page }) => {
  await aircraftAndPacks(page, 3);
  await startSession(page, 'recreational');

  // Pack 1 crashes
  await start(page, true);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  let sheet = page.getByRole('dialog');
  await sheet.getByRole('checkbox', { name: 'Crashed' }).check();
  // a Recreational crash never asks the Part 107 question
  await expect(sheet.getByText(/Anyone hurt/)).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Stop', exact: true }).click();

  // Start now carries a quiet mark for the aircraft; the suggested Pack 2 is clean, and Start still works
  const ready = page.getByRole('region', { name: 'Start a flight' });
  await expect(ready.getByText('Nazgul: Crash check.')).toBeVisible();
  await expect(ready.getByText(/Pack 2: Crash check/)).toHaveCount(0);
  await expect(ready.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();

  // Pack 2 crashes too: the aircraft's checks add up, and each pack has its own
  await start(page, false);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  sheet = page.getByRole('dialog');
  await sheet.getByRole('checkbox', { name: 'Crashed' }).check();
  await sheet.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(ready.getByText('Nazgul: Crash check · 2 crashes.')).toBeVisible();
  await noOverflow(page);
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('region', { name: 'Session summary' }).getByRole('button', { name: 'Done' }).click();

  // Today: aircraft first, then each pack
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  const attention = page.getByRole('region', { name: 'Needs attention' });
  const items = attention.getByRole('listitem');
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText('Nazgul');
  await expect(items.nth(0)).toContainText('Crash check · 2 crashes');
  await expect(items.nth(1)).toContainText('Pack 1');
  await expect(items.nth(2)).toContainText('Pack 2');
  await noOverflow(page);
  await tapTargets([
    attention.getByRole('button', { name: /Checked, it's fine/ }),
    attention.getByRole('button', { name: 'Looks fine: pack 1' }),
    attention.getByRole('link', { name: 'Retire: pack 2' }),
  ]);

  // the pack card badge on Packs
  await page.getByRole('link', { name: 'Packs', exact: true }).click();
  await expect(h1(page, 'Packs')).toBeVisible();
  await expect(card(page, 1)).toContainText('Crash check');
  await page.getByRole('link', { name: 'Today', exact: true }).click();

  // clear each: aircraft "Checked, it's fine", pack 1 "Looks fine", pack 2 retired
  await attention.getByRole('button', { name: /Checked, it's fine/ }).click();
  await expect(items).toHaveCount(2);
  await attention.getByRole('button', { name: 'Looks fine: pack 1' }).click();
  await expect(items).toHaveCount(1);
  await attention.getByRole('link', { name: 'Retire: pack 2' }).click();
  await expect(h1(page, 'Pack 2')).toBeVisible();
  await page.getByRole('button', { name: 'Retire', exact: true }).click();
  await page.getByRole('button', { name: 'Retire pack 2' }).click();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(attention.getByText('Nothing needs attention.')).toBeVisible();
});

test('a Part 107 crash that is reportable lands on Today and can be marked reported', async ({ page }) => {
  await aircraftAndPacks(page, 1);
  await startSession(page, 'part107');
  await start(page, true);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('checkbox', { name: 'Crashed' }).check();
  const question = sheet.getByRole('group', { name: 'Anyone hurt, or over $500 damage to other property?' });
  await expect(question.getByRole('radio', { name: 'No' })).toBeChecked();
  await noOverflow(page);
  await tapTargets([question.locator('label').nth(0), question.locator('label').nth(1)]);
  await question.getByRole('radio', { name: 'Yes' }).check();
  await sheet.getByRole('button', { name: 'Stop', exact: true }).click();

  // the answer can be edited on the flight: No, then back to Yes
  const flights = page.getByRole('region', { name: "This session's flights" });
  await expect(flights).toContainText('Hurt, or over $500 damage: Yes');
  await flights.getByRole('button', { name: 'Change to No' }).click();
  await expect(flights).toContainText('Hurt, or over $500 damage: No');
  await flights.getByRole('button', { name: 'Change to Yes' }).click();
  await expect(flights).toContainText('Hurt, or over $500 damage: Yes');
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await page.getByRole('region', { name: 'Session summary' }).getByRole('button', { name: 'Done' }).click();

  // Today: the accident leads the list with its deadline ten days out
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  const due = new Date();
  due.setDate(due.getDate() + 10);
  const dueText = due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const attention = page.getByRole('region', { name: 'Needs attention' });
  const items = attention.getByRole('listitem');
  await expect(items.nth(0)).toContainText('Reportable accident · Nazgul, pack 1');
  await expect(items.nth(0)).toContainText(`Report by ${dueText}`);
  await expect(items.nth(1)).toContainText('Nazgul');
  await expect(items.nth(2)).toContainText('Pack 1');
  await noOverflow(page);
  await tapTargets([attention.getByRole('button', { name: /Mark reported/ }), attention.getByRole('button', { name: /Not reportable/ })]);

  // twelve days later it is Overdue (the clock is faked for the reload)
  await page.clock.setFixedTime(new Date(Date.now() + 12 * 86_400_000));
  await page.reload();
  await expect(items.nth(0)).toContainText(`Overdue · was due ${dueText}`);
  await page.clock.setFixedTime(new Date());
  await page.reload();
  await expect(items.nth(0)).toContainText(`Report by ${dueText}`);

  // Mark reported with a reference clears the line
  await attention.getByRole('button', { name: /Mark reported/ }).click();
  const report = page.getByRole('dialog', { name: 'Mark reported' });
  await expect(report.getByLabel('Reported on')).toBeVisible();
  await report.getByLabel(/Reference/).fill('DroneZone 4821');
  await noOverflow(page);
  await report.getByRole('button', { name: 'Save' }).click();
  await expect(report).toBeHidden();
  await expect(attention.getByText(/Reportable accident/)).toHaveCount(0);
  await expect(items).toHaveCount(2);
});

test('Today splits charged packs FPV / camera / No aircraft, lists Used packs and the running session', async ({ page }) => {
  await aircraftAndPacks(page, 1); // Pack 1 fits Nazgul (FPV)

  // a camera drone
  await page.goto('./#/more/gear');
  await page.getByRole('link', { name: 'Add aircraft' }).click();
  await page.getByLabel('Name').fill('Mavic');
  await page.getByRole('radio', { name: 'Camera', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(h1(page, 'Aircraft & gear')).toBeVisible();

  // Pack 2 fits both, Pack 3 only the camera, Pack 4 neither
  const addPack = async (fits: string[]) => {
    await page.goto('./#/packs/new');
    for (const name of ['Nazgul', 'Mavic']) {
      const box = page.getByRole('checkbox', { name });
      if (fits.includes(name)) await box.check();
      else await box.uncheck();
    }
    await page.getByRole('button', { name: 'Add pack' }).click();
    await expect(h1(page, 'Packs')).toBeVisible();
  };
  await addPack(['Nazgul', 'Mavic']);
  await card(page, 2).getByRole('button', { name: /Storage/ }).click();
  await addPack(['Mavic']);
  await card(page, 3).getByRole('button', { name: /Storage/ }).click();
  await addPack([]);
  await card(page, 4).getByRole('button', { name: /Storage/ }).click();
  await expect(page.getByRole('region', { name: 'Charged' }).getByRole('listitem')).toHaveCount(4);
  // Pack 1 was charged for Nazgul only; Pack 2 fits both because the default ticks every aircraft
  await card(page, 1).getByRole('button', { name: /Charged/ }).click(); // Charged -> Used
  await expect(page.getByRole('region', { name: 'Used' }).getByRole('listitem')).toHaveCount(1);

  await page.getByRole('link', { name: 'Today', exact: true }).click();
  const charged = page.getByRole('region', { name: 'Charged' });
  await expect(charged.getByRole('list', { name: 'Charged FPV packs' }).getByRole('listitem')).toHaveCount(1);
  await expect(charged.getByRole('list', { name: 'Charged FPV packs' })).toContainText('Pack 2');
  await expect(charged.getByRole('list', { name: 'Charged Camera packs' }).getByRole('listitem')).toHaveCount(2);
  await expect(charged.getByRole('list', { name: 'Charged Camera packs' })).toContainText('Pack 2');
  await expect(charged.getByRole('list', { name: 'Charged Camera packs' })).toContainText('Pack 3');
  await expect(charged.getByRole('list', { name: 'Charged No aircraft packs' })).toContainText('Pack 4');
  await expect(page.getByRole('region', { name: 'Used' }).getByRole('list', { name: 'Used packs' })).toContainText('Pack 1');
  await expect(page.getByRole('region', { name: 'Running session' })).toHaveCount(0);
  await noOverflow(page);
  await tapTargets([charged.getByRole('link', { name: /Pack 2/ }).first(), page.getByRole('region', { name: 'Used' }).getByRole('link', { name: /Pack 1/ })]);

  // a running session shows its card, which leads back to Fly
  await startSession(page, 'recreational');
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  const running = page.getByRole('region', { name: 'Running session' });
  await expect(running).toContainText('Back field');
  await expect(running).toContainText('Recreational');
  await noOverflow(page);
  await running.getByRole('link').click();
  await expect(h1(page, 'Fly')).toBeVisible();
});
