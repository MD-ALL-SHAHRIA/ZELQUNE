import { expect, test } from '@playwright/test';

/** Night (Dark Walnut, the default) and day (soft cream) themes. */

// A light system setting must not matter: night is the default. Desktop width: on phones the
// toggle lives in the menu.
test.use({ colorScheme: 'light', viewport: { width: 1280, height: 800 } });

test('night by default; the visitor can pick day and it is kept', async ({ page }) => {
  await page.goto('/en');
  const html = page.locator('html');
  const bg = () => html.evaluate((el) => getComputedStyle(el).backgroundColor);
  await expect(html).toHaveAttribute('data-theme', 'dark');
  expect(await bg()).toBe('rgb(20, 17, 15)');

  const toggle = page.getByTestId('theme-toggle');
  await expect(toggle).toHaveAccessibleName('Switch to light mode');
  await toggle.click();
  await expect(html).not.toHaveAttribute('data-theme', /./);
  expect(await bg()).toBe('rgb(247, 241, 232)');

  await page.reload();
  await expect(html).not.toHaveAttribute('data-theme', /./);
  await page.getByTestId('theme-toggle').click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  expect(await bg()).toBe('rgb(20, 17, 15)');
});
