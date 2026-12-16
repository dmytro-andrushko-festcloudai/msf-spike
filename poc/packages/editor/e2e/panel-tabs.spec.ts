import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [
  node('Stack', { id: 'box', padding: '16px', children: [node('Text', { id: 'hello', text: 'Hello' })] }),
  node('Stack', { id: 'other', children: [] }),
];

test.describe('Properties and Styles tabs', () => {
  test('Properties shows what the block is, Styles how it looks, and the choice stays for the next block', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="box"]').click();
    const properties = page.getByRole('tab', { name: 'Properties' });
    const styles = page.getByRole('tab', { name: 'Styles' });
    await expect(properties).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-style-group="properties"]')).toBeVisible();
    await expect(page.locator('[data-style-group="spacing"]')).toHaveCount(0);
    await expect(page.locator('[data-style-group="look"]')).toHaveCount(0);

    await styles.click();
    await expect(styles).toHaveAttribute('aria-selected', 'true');
    for (const id of ['size', 'spacing', 'look']) await expect(page.locator(`[data-style-group="${id}"]`)).toBeVisible();
    await expect(page.locator('[data-style-group="properties"]')).toHaveCount(0);

    await open.canvas.locator('[data-puck-component="other"]').click();
    await expect(page.getByRole('tab', { name: 'Styles' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-style-group="spacing"]')).toBeVisible();
  });

  test('leaves no empty bordered rows under the sections of the tab', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="hello"]').click();
    const rows = page.locator('.msf-shell__inspector form > div');
    await expect(page.locator('[data-style-group="properties"]')).toBeVisible();
    await expect(rows.filter({ visible: true })).toHaveCount(1);
    await page.getByRole('tab', { name: 'Styles' }).click();
    await expect(page.locator('[data-style-group="look"]')).toBeVisible();
    await expect(rows.filter({ visible: true }).filter({ hasNot: page.locator('[data-style-group], [role="tablist"]') })).toHaveCount(0);
  });

  test('shows where the block is as a trail: Page, its parents, then its own name', async ({ page }) => {
    const open = await openEditor(page, TREE);
    const trail = page.getByRole('navigation', { name: 'Where you are in the page' });
    await expect(trail).toHaveText('Page');
    await open.canvas.locator('[data-puck-component="hello"]').click();
    await expect(trail.getByRole('button')).toHaveText(['Page', 'Container']);
    await expect(trail.locator('[aria-current="page"]')).toHaveText('Text');
    await trail.getByRole('button', { name: 'Container' }).click();
    await expect(trail.locator('[aria-current="page"]')).toHaveText('Container');
    await trail.getByRole('button', { name: 'Page' }).click();
    await expect(trail.getByRole('button')).toHaveCount(0);
  });
});
