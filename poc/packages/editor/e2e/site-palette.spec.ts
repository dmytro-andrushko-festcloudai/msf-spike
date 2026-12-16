import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>, children?: TreeNode[]): TreeNode => ({ type, props: { ...props, ...(children ? { children } : {}) } as TreeNode['props'] });

const TREE: TreeNode[] = [
  node('Stack', { id: 'site-header', as: 'header' }, [node('Text', { id: 'promo', text: 'Promo' })]),
  node('Stack', { id: 'body-box', as: 'div' }, [node('Text', { id: 'body', text: 'Body' })]),
  node('Stack', { id: 'site-footer', as: 'footer' }, [node('Text', { id: 'small', text: 'Small' })]),
];

test.describe('the Add panel offers the ready header and footer only in their zone', () => {
  test('SiteHeader in the header zone, SiteFooter in the footer zone, neither in the body', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, TREE);
    const tile = (name: string) => page.getByTestId(`drawer-item:${name.replace(' ', '')}`);

    await open.canvas.locator('[data-puck-component="body"]').click();
    await expect(tile('Text')).toBeVisible();
    await expect(tile('Site Header')).toBeHidden();
    await expect(tile('Site Footer')).toBeHidden();

    // The action bar of the selected block floats over the next one, so the click goes to a corner of the block.
    await open.canvas.locator('[data-puck-component="promo"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(tile('Site Header')).toBeVisible();
    await expect(tile('Site Footer')).toBeHidden();

    await open.canvas.locator('[data-puck-component="small"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(tile('Site Footer')).toBeVisible();
    await expect(tile('Site Header')).toBeHidden();
  });

  test('a hovered block shows an outline and no fill', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="body"]').hover();
    const painted = await page.evaluate(() => {
      const hovered = [...document.querySelectorAll<HTMLElement>("[class*='DraggableComponent-overlay_'], [class*='DropZone--hoveringOverArea'], [class*='DropZone--isAreaSelected']")].map((e) => getComputedStyle(e).backgroundColor);
      return hovered;
    });
    expect(painted.length).toBeGreaterThan(0);
    for (const color of painted) expect(color).toBe('rgba(0, 0, 0, 0)');
  });
});
