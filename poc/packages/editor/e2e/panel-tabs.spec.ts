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
});
