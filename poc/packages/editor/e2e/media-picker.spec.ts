import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [
  node('Stack', {
    id: 'box',
    padding: '16px',
    children: [node('Image', { id: 'pic', src: '/block-assets/placeholder-square.svg', alt: 'Picture' })],
  }),
];

test.describe('choosing an image from the library', () => {
  test('the Image panel offers the library instead of an address, and a choice changes the image on the canvas', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="pic"]').click();
    const panel = page.locator('[data-field="src"]');
    await expect(panel.getByRole('button', { name: 'Change image' })).toBeVisible();
    await expect(panel.locator('input[type="text"]')).toHaveCount(0);

    await panel.getByRole('button', { name: 'Change image' }).click();
    const dialog = page.getByRole('dialog', { name: 'Media' });
    const site = dialog.locator('[data-media-section="site"]');
    await expect(site.locator('img')).toHaveCount(2);
    await dialog.getByLabel('Search by name').fill('wide');
    await expect(site.locator('img')).toHaveCount(1);
    await dialog.locator('[data-media-id="m1"]').click();

    await expect(open.canvas.locator('[data-puck-component="pic"] img, img#pic').first()).toHaveAttribute('src', '/block-assets/placeholder-16x9.svg');
    await expect(dialog).toHaveCount(0);
  });

  test('a shared picture can be chosen and has no delete button', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="pic"]').click();
    await page.locator('[data-field="src"]').getByRole('button', { name: 'Change image' }).click();
    const dialog = page.getByRole('dialog', { name: 'Media' });
    const shared = dialog.locator('[data-media-section="shared"]');
    await expect(shared.locator('[aria-label^="Delete"]')).toHaveCount(0);
    await shared.locator('[data-media-id="stock-landscape-sand"]').click();
    await expect(open.canvas.locator('[data-puck-component="pic"] img, img#pic').first()).toHaveAttribute('src', '/stock/landscape-sand.svg');
  });

  test('a container offers a background image under Look', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="box"]').click();
    await page.getByRole('tab', { name: 'Styles' }).click();
    const field = page.locator('[data-field="backgroundImage"]');
    await field.getByRole('button', { name: 'Choose image' }).click();
    await page.getByRole('dialog', { name: 'Media' }).locator('[data-media-id="m2"]').click();
    const background = await open.canvas.locator('[data-puck-component="box"]').evaluate((e) => getComputedStyle(e).backgroundImage);
    expect(background).toContain('/block-assets/placeholder-square.svg');
    await expect(field.getByRole('button', { name: 'Remove image' })).toBeVisible();
  });

  test('deleting an image a page shows asks first and says where', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="pic"]').click();
    await page.locator('[data-field="src"]').getByRole('button', { name: 'Change image' }).click();
    const dialog = page.getByRole('dialog', { name: 'Media' });
    await dialog.getByLabel('Delete wide.png').click();
    const ask = dialog.getByRole('alertdialog');
    await expect(ask).toContainText('This image is used on 1 page. Delete it anyway?');
    await expect(ask).toContainText('Home (on the site)');
    await ask.getByRole('button', { name: 'Keep image' }).click();
    await expect(ask).toHaveCount(0);
    await expect(dialog.locator('[data-media-id="m1"]')).toBeVisible();
  });
});
