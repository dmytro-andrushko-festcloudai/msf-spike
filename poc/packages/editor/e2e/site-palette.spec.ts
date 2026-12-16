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

  test('a note says what to do when no area is selected, and why a zone that has its block is not offered another', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const full: TreeNode[] = [
      node('Stack', { id: 'site-header', as: 'header' }, [node('SiteHeader', { id: 'hd' })]),
      node('Stack', { id: 'body-box', as: 'div' }, [node('Text', { id: 'body', text: 'Body' })]),
      node('Stack', { id: 'site-footer', as: 'footer' }, [node('Text', { id: 'small', text: 'Small' })]),
    ];
    const open = await openEditor(page, full);
    const note = page.locator('[data-msf-palette-note]');
    await expect(note).toContainText('select the header or footer area first');

    await open.canvas.locator('[data-puck-component="site-header"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(note).toContainText('This area already has a header. Delete it first to add another one');
    await expect(page.getByTestId('drawer-item:SiteHeader')).toBeHidden();
    await expect(page.getByTestId('drawer-item:SiteFooter')).toBeHidden();

    await open.canvas.locator('[data-puck-component="small"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(note).toHaveCount(0);
    await expect(page.getByTestId('drawer-item:SiteFooter')).toBeVisible();
  });

  test('a block placed in the wrong area is explained in plain words on the block itself', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const wrong: TreeNode[] = [node('Stack', { id: 'site-header', as: 'header' }, [node('SiteFooter', { id: 'odd' })]), node('Text', { id: 'body', text: 'Body' })];
    const open = await openEditor(page, wrong);
    await open.canvas.locator('[data-puck-component="odd"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(page.getByTestId('block-problems')).toContainText('The site footer block can only be placed directly in the site footer');
    await expect(page.getByTestId('block-problems')).not.toContainText('props.');
  });

  test('dragging a block over an area still shows where it would land: a dashed outline, without the fill', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, TREE);
    const tile = page.getByTestId('drawer-item:Text');
    const target = await open.canvas.locator('[data-puck-component="body-box"]').boundingBox();
    const from = await tile.boundingBox();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(from!.x + 40, from!.y + 40, { steps: 5 });
    await page.mouse.move(target!.x + target!.width / 2, target!.y + target!.height / 2, { steps: 15 });
    await page.waitForTimeout(300);
    const cue = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[class*='DropZone--hoveringOverArea'], [class*='DropZone--isEnabled'], [class*='DropZone-linePlaceholder']")].map((e) => ({ outline: getComputedStyle(e).outlineStyle, fill: getComputedStyle(e).backgroundColor, cls: String(e.className) })));
    await page.mouse.up();
    expect(cue.some((c) => c.outline === 'dashed' || /linePlaceholder/.test(c.cls))).toBe(true);
    for (const c of cue.filter((c) => /hoveringOverArea/.test(c.cls))) expect(c.fill).toBe('rgba(0, 0, 0, 0)');
  });
});
