import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [
  node('Stack', {
    id: 'site-header',
    as: 'header',
    direction: 'row',
    children: [node('Link', { id: 'site-header-logo', text: 'Grain', href: '/' }), node('Stack', { id: 'site-header-nav', as: 'nav', direction: 'row', children: [] })],
  }),
  node('Text', { id: 'body', text: 'Body' }),
  node('Stack', { id: 'site-footer', as: 'footer', children: [node('Text', { id: 'site-footer-copyright', text: '© Grain' })] }),
];

test.describe('the site header and footer built from blocks', () => {
  test('are rows marked Global in Layers, and a page can hide them', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await page.getByTestId('rail:outline').click();
    const layers = page.locator('.msf-layers');
    await expect(layers.locator('.msf-layers__global')).toHaveCount(2);
    await expect(layers.locator('.msf-layers__global').first()).toContainText('Header');
    await expect(layers.locator('.msf-layers__global').last()).toContainText('Footer');

    await page.getByTestId('layers:header-visibility').click();
    await expect(layers.locator('.msf-layers__global[data-hidden]')).toHaveCount(1);
    await expect(open.canvas.locator('[data-puck-component="site-header"]')).toBeVisible();
  });

  test('cannot be deleted or duplicated, and the bar says they are global', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="site-footer"]').click();
    await expect(page.getByText('Global', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /duplicate/i })).toHaveCount(0);
  });

  test('a body Stack that is a header is an ordinary block that can be deleted', async ({ page }) => {
    const open = await openEditor(page, [node('Stack', { id: 'plain', as: 'header', children: [] }), node('Text', { id: 'body', text: 'Body' })]);
    await open.canvas.locator('[data-puck-component="plain"]').click();
    await expect(page.getByRole('button', { name: /delete/i }).first()).toBeVisible();
  });
});
