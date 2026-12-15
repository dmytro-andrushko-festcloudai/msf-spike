import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [node('Stack', { id: 'box', children: [node('Input', { id: 'field', name: 'qty', label: 'Quantity' })] })];

test.describe('Input field in the panel', () => {
  test('shows the settings that fit the kind of field, and keeps the field name under Advanced', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="field"]').click();
    const general = page.locator('[data-style-group="properties"]');
    await expect(general.locator('[data-field="multiline"]')).toBeVisible();
    for (const key of ['rows', 'min', 'max', 'step', 'stepper', 'name']) await expect(general.locator(`[data-field="${key}"]`)).toHaveCount(0);

    await general.locator('[data-field="type"] select').selectOption('number');
    for (const key of ['min', 'max', 'step', 'stepper']) await expect(general.locator(`[data-field="${key}"]`)).toBeVisible();
    await expect(general.locator('[data-field="multiline"]')).toHaveCount(0);
    await expect(open.canvas.locator('input[type="number"]')).toHaveCount(1);

    await general.locator('[data-field="type"] select').selectOption('text');
    await general.locator('[data-field="multiline"]').getByText('Yes', { exact: true }).click();
    await expect(general.locator('[data-field="rows"]')).toBeVisible();
    await expect(open.canvas.locator('textarea')).toHaveCount(1);

    await page.getByRole('tab', { name: 'Styles' }).click();
    await page.locator('summary:visible', { hasText: 'Advanced' }).click();
    await expect(page.locator('[data-style-group="extra"] [data-field="name"]')).toBeVisible();
  });
});
