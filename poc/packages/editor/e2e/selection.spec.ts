import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const TREE: TreeNode[] = [
  { type: 'Stack', props: { id: 'band', bgColor: 'var(--color-primary-default)', padding: '40px', children: [{ type: 'Text', props: { id: 'title', text: 'Heading' } }] } },
];

test('a selected or hovered block is outlined but not tinted, so its own colours stay readable', async ({ page }) => {
  const open = await openEditor(page, TREE);
  const band = open.canvas.locator('[data-puck-component="band"]');
  await band.hover();
  await band.click();
  const overlay = page.locator('[class*="DraggableComponent--isSelected"] > [class*="DraggableComponent-overlayWrapper"] > [class*="DraggableComponent-overlay_"]').first();
  await expect(overlay).toBeAttached();
  expect(await overlay.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  expect(await overlay.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
});
