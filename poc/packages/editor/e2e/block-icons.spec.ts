import { expect, test } from '@playwright/test';
import { openEditor } from './support/fixture';

test('blocks in the Add panel have their icon beside the card, and the icon is only decoration', async ({ page }) => {
  await openEditor(page, []);
  const icons = page.locator('img[src^="data:image/svg+xml"]');
  await expect(icons.first()).toBeVisible();
  expect(await icons.count()).toBeGreaterThanOrEqual(20);
  await expect(icons.first()).toHaveAttribute('alt', '');
});
