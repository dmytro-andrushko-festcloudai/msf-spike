import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const TREE: TreeNode[] = [{ type: 'Stack', props: { id: 'box', children: [{ type: 'Text', props: { id: 'hello', text: 'Hello' } }] } }];

test('the Size section: one choice per axis, the number only for Fixed, limits folded away', async ({ page }) => {
  const editor = await openEditor(page, TREE);
  await editor.canvas.locator('[data-puck-component="box"]').click();
  await page.getByRole('tab', { name: 'Styles' }).click();
  const size = page.locator('[data-style-group="size"]');
  const width = size.getByRole('group', { name: 'Width' });
  await expect(width.getByRole('button', { name: 'Hug' })).toHaveAttribute('aria-pressed', 'true');
  await expect(size.locator('[data-field="width"]')).toHaveCount(0);
  await expect(size.locator('[data-style-subgroup="limits"]')).toHaveAttribute('data-closed', '');
  await expect(size.locator('[data-field="minWidth"]')).toBeHidden();

  await width.getByRole('button', { name: 'Fixed' }).click();
  await expect(width.getByRole('button', { name: 'Fixed' })).toHaveAttribute('aria-pressed', 'true');
  const number = size.locator('[data-field="width"] input');
  await number.fill('300px');
  await expect(editor.canvas.locator('[data-puck-component="box"]')).toHaveCSS('width', '300px');
  await width.getByRole('button', { name: 'Fill' }).click();
  await expect(size.locator('[data-field="width"]')).toHaveCount(0);

  await size.getByText('Limits').click();
  await size.locator('[data-field="maxWidth"] input').fill('200px');
  await expect(size.getByText('1 set')).toBeVisible();
});
