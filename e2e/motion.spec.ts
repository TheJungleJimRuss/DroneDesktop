import { expect, test, type Page } from '@playwright/test';

// The other suites run with reduced motion (playwright.config.ts); this one keeps motion on, so the sheets'
// slide-in and exit really play (spec motion-polish §1).
test.use({ reducedMotion: 'no-preference' });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('with motion on, a sheet slides in and closes from Escape and from its own button', async ({ page }) => {
  await page.goto('./#/fly');
  await page.getByRole('link', { name: 'Add your first aircraft' }).click();
  await page.getByLabel('Name').fill('Nazgul');
  await page.getByRole('radio', { name: 'FPV', exact: true }).check();
  await page.getByRole('button', { name: 'Add aircraft' }).click();
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();

  await page.getByRole('button', { name: 'End session' }).click();
  const sheet = page.getByRole('dialog', { name: 'End session' });
  // mid-slide: the sheet starts below the fold, and the page never scrolls sideways
  expect(await noOverflow(page)).toBe(true);
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheet.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  expect(await noOverflow(page)).toBe(true);

  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  await page.getByRole('button', { name: 'End session' }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Keep flying' }).click();
  await expect(sheet).toHaveCount(0);
  // the session is still running: Keep flying only closed the sheet
  await expect(page.getByRole('button', { name: 'End session' })).toBeVisible();
});

/** Records each view transition: its types, and the screen heading once the update has run (the "new" snapshot). */
async function recordTransitions(page: Page) {
  await page.addInitScript(() => {
    const log: { types?: string[]; newHeading?: string | null; ran?: boolean }[] = [];
    (window as unknown as { transitions: typeof log }).transitions = log;
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((arg: StartViewTransitionOptions) => {
      const entry: (typeof log)[number] = { types: arg.types ? [...arg.types] : undefined };
      log.push(entry);
      const transition = start(arg);
      void transition.ready.then(() => {
        entry.ran = true;
        entry.newHeading = document.querySelector('main h1')?.textContent ?? null;
      });
      return transition;
    }) as typeof document.startViewTransition;
  });
}

const transitions = (page: Page) =>
  page.evaluate(() => (window as unknown as { transitions: { types?: string[]; newHeading?: string | null; ran?: boolean }[] }).transitions);

/**
 * How many elements carry each view-transition-name, leaving out the tabs' own icon and label parts
 * (tab-icon-*, tab-label-*), whose names are unique by construction.
 */
const vtNames = (page: Page) =>
  page.evaluate(() => {
    const counts: Record<string, number> = {};
    for (const el of document.querySelectorAll('*')) {
      const name = getComputedStyle(el).viewTransitionName;
      if (name && name !== 'none') counts[name] = (counts[name] ?? 0) + 1;
    }
    for (const name of Object.keys(counts)) if (/^tab-(icon|label)-/.test(name) && counts[name] === 1) delete counts[name];
    return counts;
  });

for (const width of [375, 768]) {
  test(`with motion on at ${width}px, a tab change and a drill-down land on the right screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await recordTransitions(page);
    await page.goto('./#/today');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    expect(await vtNames(page)).toEqual({ root: 1, tabbar: 1, 'tab-pill': 1 });

    // tab to tab: a crossfade, and the new screen is in the new snapshot
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'More' })).toBeVisible();
    await expect.poll(() => transitions(page)).toEqual([{ types: ['tab'], ran: true, newHeading: 'More' }]);
    expect((await vtNames(page))['tab-pill']).toBe(1);

    // into a detail page and back
    await page.getByRole('main').getByRole('link', { name: /Aircraft & gear/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Aircraft & gear' })).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Back' }).click();
    const heading = page.getByRole('heading', { level: 1, name: 'More' });
    await expect(heading).toBeVisible();
    await expect.poll(async () => (await transitions(page)).slice(1)).toEqual([
      { types: ['forward'], ran: true, newHeading: 'Aircraft & gear' },
      { types: ['back'], ran: true, newHeading: 'More' },
    ]);
    // after the back transition, focus is on the screen heading
    await expect(heading).toBeFocused();

    // Fly has its own button and no pill; the bar is still the one tabbar
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Fly' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Fly' })).toBeVisible();
    expect(await vtNames(page)).toEqual({ root: 1, tabbar: 1 });
    expect(await noOverflow(page)).toBe(true);
  });
}

test('with motion on, the tab icons and labels stay above the pill as it slides left', async ({ page }) => {
  await page.goto('./#/more');
  await expect(page.getByRole('heading', { level: 1, name: 'More' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' }).click();
  // the pseudo-elements exist only while the transition runs
  await page.waitForFunction(() => document.getAnimations().length > 0);
  const layers = await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.pause();
    const z = (name: string) => Number(getComputedStyle(document.documentElement, `::view-transition-group(${name})`).zIndex) || 0;
    return { pill: z('tab-pill'), icon: z('tab-icon-today'), label: z('tab-label-today') };
  });
  expect(layers.icon).toBeGreaterThan(layers.pill);
  expect(layers.label).toBeGreaterThan(layers.pill);
});

test('with motion on, the Papers card opens and closes', async ({ page }) => {
  await page.goto('./#/more/papers');
  await page.getByRole('button', { name: 'Show Papers card' }).click();
  const card = page.getByRole('dialog', { name: 'Papers card' });
  await expect(card).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);
});

test('with motion on, a running flight shows a pulsing dot, never moving digits, and a band on other tabs', async ({ page }) => {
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
  await expect(page.getByRole('region', { name: 'Charged' }).getByRole('listitem')).toHaveCount(1);
  await page.goto('./#/fly');
  const setup = page.getByRole('region', { name: 'Session setup' });
  await setup.getByLabel('Spot name').fill('Back field');
  await setup.getByRole('button', { name: 'Save spot and start session' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();

  // the arch: the dot pulses, the timer itself never animates
  const timer = page.getByRole('region', { name: 'Running flight' }).getByRole('timer');
  await expect(timer).toBeVisible();
  const motion = (el: Element) => getComputedStyle(el).animationName;
  expect(await timer.evaluate(motion)).toBe('none');
  expect(await timer.locator('[aria-hidden="true"]').evaluate(motion)).toMatch(/rec-pulse/);

  // another tab: the band, with its dot; its timer doesn't animate either
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' }).click();
  const band = page.getByRole('region', { name: 'Running flight' });
  await expect(band).toBeVisible();
  const dot = band.locator('[aria-hidden="true"]');
  await expect(dot).toHaveCount(1);
  expect(await dot.evaluate(motion)).toMatch(/rec-pulse/);
  expect(await dot.locator('..').evaluate(motion)).toBe('none');
  expect(await noOverflow(page)).toBe(true);

  // Stop from the band: it slides away, then is gone
  await band.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Running flight' })).toHaveCount(0);
  expect(await noOverflow(page)).toBe(true);
});
