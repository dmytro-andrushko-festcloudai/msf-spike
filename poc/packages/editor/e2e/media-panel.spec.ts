import { expect, test } from '@playwright/test';
import { openEditor } from './support/fixture';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64');

test.describe('the Media tab', () => {
  test('lists the pictures of the site and the shared ones in two sections', async ({ page }) => {
    await openEditor(page, []);
    await page.getByRole('button', { name: 'Media', exact: true }).click();
    const drawer = page.getByRole('region', { name: 'Media' });
    await expect(drawer.getByRole('region', { name: 'This site' }).locator('img')).toHaveCount(2);
    const shared = drawer.getByRole('region', { name: 'Shared' });
    await expect(shared.locator('img')).toHaveCount(9);
    await expect(shared).toContainText('Shared photos are available to every site and cannot be deleted');
  });

  test('uploads, finds and deletes the own picture, and never offers delete on a shared one', async ({ page }) => {
    await openEditor(page, []);
    await page.getByRole('button', { name: 'Media', exact: true }).click();
    const drawer = page.getByRole('region', { name: 'Media' });
    const site = drawer.getByRole('region', { name: 'This site' });
    const shared = drawer.getByRole('region', { name: 'Shared' });

    await site.getByLabel('Upload an image').setInputFiles({ name: 'mug.png', mimeType: 'image/png', buffer: PNG });
    await expect(site.getByRole('img', { name: 'mug.png' })).toBeVisible();

    await drawer.getByLabel('Search by name').fill('mug');
    await expect(site.locator('img')).toHaveCount(1);
    await expect(shared.locator('img')).toHaveCount(0);
    await drawer.getByLabel('Search by name').fill('');

    await site.getByLabel('Delete mug.png').click();
    await expect(site.getByRole('img', { name: 'mug.png' })).toHaveCount(0);

    await expect(shared.getByRole('button')).toHaveCount(0);
    await expect(shared.locator('[aria-label^="Delete"]')).toHaveCount(0);
  });
});
