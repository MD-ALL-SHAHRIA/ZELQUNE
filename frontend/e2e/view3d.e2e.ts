import { expect, test } from '@playwright/test';

test('a printed piece opens in 3D, its light switches, the views move, and it closes again', async ({
  page,
}) => {
  const shown = await page.goto('/en/products/ember-lamp');
  test.skip(shown?.status() === 404, 'needs the owner’s catalog, not the demo range');
  await page.getByTestId('view-3d').click();
  const dialog = page.getByTestId('view-3d-dialog');
  await expect(dialog).toHaveAttribute('data-state3d', 'ready', { timeout: 30_000 });
  await expect(dialog.locator('canvas')).toBeVisible();
  // It opens in its room; the studio is one tap away.
  await expect(dialog.getByRole('button', { name: 'In a room' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // On the Night theme (the default) a lamp opens with its light on.
  await dialog.getByRole('button', { name: 'Light off' }).click();
  await dialog.getByRole('button', { name: 'Light on' }).click();
  await expect(dialog.getByRole('button', { name: 'Light off' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Studio 360°' }).click();
  const closeUp = dialog.getByRole('button', { name: 'Close up' });
  await closeUp.click();
  await expect(closeUp).toHaveAttribute('aria-pressed', 'true');
  // The size view writes the shop's own measurements beside the piece.
  await dialog.getByRole('button', { name: 'Size' }).click();
  await expect(dialog.getByTestId('view-3d-size')).toContainText('cm');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a wall piece has no 3D button', async ({ page }) => {
  const shown = await page.goto('/en/products/wren-bookshelf');
  test.skip(shown?.status() === 404, 'needs the owner’s catalog, not the demo range');
  await expect(page.getByTestId('view-3d')).toHaveCount(0);
});

test('phones get a bottom bar, and checkout keeps to one task', async ({ page }) => {
  await page.goto('/en');
  const bar = page.getByTestId('tab-bar');
  await expect(bar.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  await bar.getByRole('link', { name: 'Shop' }).click();
  await expect(page).toHaveURL(/\/en\/shop$/);
  await bar.getByRole('button', { name: 'Cart' }).click();
  await expect(page.getByRole('dialog', { name: 'Cart' })).toBeVisible();
  await page.goto('/en/checkout');
  await expect(bar).toHaveCount(0);
});

test.describe('on an Android phone', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  });

  test('a piece can be placed in the customer’s own room', async ({ page, request }) => {
    const shown = await page.goto('/en/products/ember-lamp');
    test.skip(shown?.status() === 404, 'needs the owner’s catalog, not the demo range');
    await page.getByTestId('view-3d').click();
    await expect(page.getByTestId('view-3d-home')).toBeVisible({ timeout: 30_000 });
    const iphone = await request.head('/ar/ember-lamp.usdz');
    expect(iphone.headers()['content-type']).toBe('model/vnd.usdz+zip');
    const android = await request.head('/ar/ember-lamp.glb');
    expect(android.headers()['content-type']).toContain('model/gltf-binary');
  });
});
