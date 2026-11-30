import { expect, test, type Page } from '@playwright/test';

const DAY_BG = 'rgb(245, 236, 210)'; // Wheatfield
const NIGHT_BG = 'rgb(26, 11, 10)'; // Ember

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

// The phone's own dark mode must not switch the app: Night is only the pilot's choice.
test.use({ colorScheme: 'dark' });

test('Appearance under More switches Day / Night, starts on Day and keeps the choice', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));

  await page.goto('./#/more');
  const appearance = page.getByRole('group', { name: 'Appearance' });
  const day = appearance.getByRole('radio', { name: /Day/ });
  const night = appearance.getByRole('radio', { name: /Night/ });

  await expect(day).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
  expect(await background(page)).toBe(DAY_BG);

  await night.check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  expect(await background(page)).toBe(NIGHT_BG);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#1a0b0a$/i);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(night).toBeChecked();

  for (const choice of await appearance.locator('label').all()) {
    const box = (await choice.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }

  await day.check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
  expect(await background(page)).toBe(DAY_BG);
  expect(errors).toEqual([]);
});
