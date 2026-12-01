import { expect, test, type Page } from '@playwright/test';

// Ticket 17: wide-screen layouts at tablet (768) and desktop (1440). The 375px specs cover the phone.

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const card = (page: Page, n: number) => page.getByRole('listitem').filter({ has: page.getByText(`Pack ${n}`, { exact: true }) });

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

/** An aircraft, two Charged packs, a session at Back field and a running flight on Pack 1. */
async function runningFlight(page: Page) {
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
  await expect(page.getByRole('region', { name: 'Charged' }).getByRole('listitem')).toHaveCount(2);

  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await page.getByRole('region', { name: 'Start a flight' }).getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
  await expect(page.getByRole('region', { name: 'Running flight' }).getByRole('timer')).toBeVisible();
}

/** The open dialog sits in the middle of the window, clear of every edge. */
async function centred(page: Page) {
  const box = (await page.getByRole('dialog').boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(2);
  expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThanOrEqual(2);
  expect(box.y).toBeGreaterThan(0);
  expect(box.y + box.height).toBeLessThan(height);
}

for (const size of [
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
]) {
  test.describe(`${size.name} ${size.width}px`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, isMobile: false, hasTouch: false });

    let errors: string[] = [];
    test.beforeEach(async ({ page }) => {
      errors = [];
      page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
      page.on('pageerror', (error) => errors.push(error.message));
    });
    test.afterEach(() => expect(errors).toEqual([]));

    test('a top bar with text tabs and the Fly pill at its right end; no bottom tabs', async ({ page }) => {
      await page.goto('./');
      await expect(h1(page, 'Today')).toBeVisible();
      const bar = (await nav(page).boundingBox())!;
      expect(bar.y).toBe(0);
      expect(bar.width).toBe(size.width);
      expect(bar.height).toBeLessThan(100);
      const links = nav(page).getByRole('link');
      await expect(links).toHaveText(['Today', 'Flights', 'Packs', 'More', 'Fly']);
      const fly = (await nav(page).getByRole('link', { name: 'Fly' }).boundingBox())!;
      const more = (await nav(page).getByRole('link', { name: 'More' }).boundingBox())!;
      expect(fly.x).toBeGreaterThan(more.x + more.width);
      // at the right end, lined up with the board's edge (1320px board, 20px gutter)
      const boardRight = Math.min(size.width, (size.width + 1320) / 2) - 20;
      expect(Math.abs(fly.x + fly.width - boardRight)).toBeLessThanOrEqual(1);
      for (const link of await links.all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // nothing pinned to the bottom of the window
      const bottomNav = await page.evaluate(
        (h) => [...document.querySelectorAll('nav')].some((n) => n.getBoundingClientRect().bottom >= h - 1),
        size.height,
      );
      expect(bottomNav).toBe(false);
      // every tab still works and the page title isn't under the bar
      for (const tab of ['Flights', 'Packs', 'More', 'Fly', 'Today']) {
        await nav(page).getByRole('link', { name: tab }).click();
        await expect(h1(page, tab)).toBeVisible();
        await expect(nav(page).getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
        expect((await h1(page, tab).boundingBox())!.y).toBeGreaterThanOrEqual(bar.height);
        await noOverflow(page);
      }
    });

    test('the running flight is a full-width band under the top bar, except on Fly; dialogs are centred', async ({ page }) => {
      await runningFlight(page);
      // on Fly there's no band: the console has the timer
      await expect(page.getByRole('region', { name: 'Running flight' })).toHaveCount(1);
      if (size.width >= 1100) {
        // desktop Fly: this session's flights beside the console
        const consoleBox = (await page.getByRole('region', { name: 'Running flight' }).boundingBox())!;
        const flights = (await page.getByRole('region', { name: "This session's flights" }).boundingBox())!;
        expect(flights.x).toBeGreaterThanOrEqual(consoleBox.x + consoleBox.width);
      }
      await noOverflow(page);

      const navBox = (await nav(page).boundingBox())!;
      for (const tab of ['Today', 'Flights', 'Packs', 'More']) {
        await nav(page).getByRole('link', { name: tab }).click();
        await expect(h1(page, tab)).toBeVisible();
        // the band comes first; Today's Fly panel has the console's own Running flight region below it
        const band = page.getByRole('region', { name: 'Running flight' }).first();
        await expect(band).toContainText('Pack 1');
        const box = (await band.boundingBox())!;
        expect(box.x).toBe(0);
        expect(box.width).toBe(size.width);
        expect(Math.abs(box.y - (navBox.y + navBox.height))).toBeLessThanOrEqual(1);
        expect((await h1(page, tab).boundingBox())!.y).toBeGreaterThanOrEqual(box.y + box.height);
        await noOverflow(page);
      }

      // Stop from the band opens a centred dialog
      await nav(page).getByRole('link', { name: 'Packs' }).click();
      const band = page.getByRole('region', { name: 'Running flight' });
      await band.getByRole('button', { name: 'Stop' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await centred(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();

      // the pack picker on Fly is centred too, and keeps focus inside the dialog
      await nav(page).getByRole('link', { name: 'Fly' }).click();
      await page.getByRole('button', { name: 'Stop', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeHidden();
      await page.getByRole('button', { name: /Pack\s*Pack 2/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await centred(page);
      expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    });

    test('boards: Today panels, Packs by charge state, Flights as a table with the session below, More as panels', async ({ page }) => {
      await runningFlight(page);
      await page.getByRole('button', { name: 'Stop', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeHidden();

      await nav(page).getByRole('link', { name: 'Today' }).click();
      for (const panel of ['Fly', 'Ready to fly', 'Packs', 'Recent flights', 'Backup']) {
        await expect(page.getByRole('region', { name: panel, exact: true })).toBeVisible();
      }
      await noOverflow(page);

      await nav(page).getByRole('link', { name: 'Packs' }).click();
      const columns = ['Charged', 'Used', 'Storage', 'Retired'].map((name) => page.getByRole('region', { name, exact: true }));
      for (const column of columns) await expect(column).toBeVisible();
      const [charged, used, storage] = await Promise.all(columns.map(async (c) => (await c.boundingBox())!));
      expect(used.x).toBeGreaterThan(charged.x);
      if (size.width >= 1100) expect(storage.y).toBe(charged.y); // four across
      else expect(storage.y).toBeGreaterThan(charged.y); // two by two
      await expect(page.getByRole('region', { name: 'Used' })).toContainText('Pack 1');
      await noOverflow(page);

      await nav(page).getByRole('link', { name: 'Flights' }).click();
      const table = page.getByRole('table');
      await expect(table.getByRole('columnheader', { name: 'Spot' })).toBeVisible();
      await expect(table.getByRole('columnheader', { name: 'Mode' })).toBeVisible({ visible: size.width >= 1100 });
      await table.getByRole('link', { name: /Back field/ }).click();
      await expect(page).toHaveURL(/#\/flights\/\d+$/);
      await expect(table).toBeVisible();
      const picked = page.getByRole('region', { name: /·|[A-Z][a-z]{2} \d+/ }).filter({ has: page.getByRole('heading', { name: 'Summary' }) });
      await expect(picked).toBeVisible();
      expect((await picked.boundingBox())!.y).toBeGreaterThan((await table.boundingBox())!.y);
      await expect(table.getByRole('row', { name: /Back field/ })).toHaveAttribute('aria-current', 'true');
      await noOverflow(page);

      await nav(page).getByRole('link', { name: 'More' }).click();
      const panels = page.getByRole('main').getByRole('link');
      await expect(panels).toHaveCount(6);
      const [first, second] = await Promise.all([panels.nth(0).boundingBox(), panels.nth(1).boundingBox()]);
      expect(second!.y).toBe(first!.y); // side by side
      await expect(panels.nth(5)).toContainText('One file with everything');
      await noOverflow(page);
    });
  });
}
