import { expect, test, type Page } from '@playwright/test';

const DAY_BG = 'rgb(245, 236, 210)'; // Wheatfield
const NIGHT_BG = 'rgb(26, 11, 10)'; // Ember

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

// The phone's own dark mode must not switch the app: Night is only the pilot's choice.
test.use({ colorScheme: 'dark' });

test('the sun/moon button switches Day / Night, starts on Day and keeps the choice', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));

  await page.goto('./#/more');
  const toggle = page.getByRole('button', { name: 'Night theme' });

  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
  expect(await background(page)).toBe(DAY_BG);
  const box = (await toggle.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  expect(await background(page)).toBe(NIGHT_BG);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#1a0b0a$/i);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // the same button on every tab
  await page.goto('./#/today');
  await page.getByRole('button', { name: 'Night theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
  expect(await background(page)).toBe(DAY_BG);
  expect(errors).toEqual([]);
});

test('the Fly button sits above the banded stripe', async ({ page }) => {
  await page.goto('./#/today');
  const fly = page.getByRole('link', { name: 'Fly' });
  const box = (await fly.locator('span').first().boundingBox())!;
  // the topmost element at the button's centre and at the stripe's height is the button, not the stripe
  const hits = await page.evaluate(
    ({ x, y }) => [document.elementFromPoint(x, y), document.elementFromPoint(x, y - 8)].map((el) => el?.closest('a')?.textContent),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  expect(hits).toEqual(['Fly', 'Fly']);
});
