import { expect, test, type Locator } from '@playwright/test';
import { openEditor, type Editor, type TreeNode } from './support/fixture';

const TREE: TreeNode[] = [
  { type: 'Stack', props: { id: 'empty', children: [] } },
  { type: 'Stack', props: { id: 'other', padding: '24px', children: [{ type: 'Text', props: { id: 't1', text: 'hello' } }] } },
];

const left = (e: Editor) => e.page.getByTestId('resize:left');
const right = (e: Editor) => e.page.getByTestId('resize:right');
const drawer = (e: Editor) => e.page.locator('.msf-shell__drawer');
const inspector = (e: Editor) => e.page.locator('.msf-shell__inspector');
const width = async (locator: Locator) => Math.round((await locator.boundingBox())!.width);
const stageWidth = (e: Editor) => e.page.locator('.msf-shell__stage').evaluate((el) => el.clientWidth);
const scale = async (e: Editor) => Number(await e.page.getByTestId('canvas-zoom').getAttribute('data-scale'));

async function dragBy(editor: Editor, handle: Locator, dx: number) {
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const { page } = editor;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y, { steps: 8 });
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
}

test.describe('resizable panels', () => {
  let editor: Editor;
  test.beforeEach(async ({ page }) => {
    editor = await openEditor(page, TREE, '', 'auto');
  });

  test('handles are focusable vertical separators with a value range', async () => {
    for (const [handle, min, max] of [
      [left(editor), 220, 480],
      [right(editor), 280, 560],
    ] as const) {
      await expect(handle).toHaveAttribute('role', 'separator');
      await expect(handle).toHaveAttribute('aria-orientation', 'vertical');
      await expect(handle).toHaveAttribute('aria-valuemin', String(min));
      await expect(handle).toHaveAttribute('aria-valuemax', String(max));
      await expect(handle).toHaveAttribute('tabindex', '0');
    }
    await expect(left(editor)).toHaveAttribute('aria-valuenow', '260');
    expect(await width(drawer(editor))).toBe(260);
  });

  test('dragging the left handle stops at the minimum and the maximum', async () => {
    await dragBy(editor, left(editor), 100);
    expect(await width(drawer(editor))).toBe(360);
    await dragBy(editor, left(editor), 800);
    expect(await width(drawer(editor))).toBe(480);
    await expect(left(editor)).toHaveAttribute('aria-valuenow', '480');
    await dragBy(editor, left(editor), -900);
    expect(await width(drawer(editor))).toBe(220);
  });

  test('dragging the right handle stops at the minimum and the maximum', async () => {
    await dragBy(editor, right(editor), -100);
    expect(await width(inspector(editor))).toBe(380);
    await dragBy(editor, right(editor), -800);
    expect(await width(inspector(editor))).toBe(560);
    await dragBy(editor, right(editor), 900);
    expect(await width(inspector(editor))).toBe(280);
  });

  test('keyboard: arrows, Shift, Home, End and double-click reset', async () => {
    const handle = left(editor);
    await handle.focus();
    await editor.page.keyboard.press('ArrowRight');
    await expect(handle).toHaveAttribute('aria-valuenow', '276');
    await editor.page.keyboard.press('Shift+ArrowRight');
    await expect(handle).toHaveAttribute('aria-valuenow', '340');
    await editor.page.keyboard.press('ArrowLeft');
    await expect(handle).toHaveAttribute('aria-valuenow', '324');
    await editor.page.keyboard.press('End');
    expect(await width(drawer(editor))).toBe(480);
    await editor.page.keyboard.press('Home');
    expect(await width(drawer(editor))).toBe(220);
    await handle.dblclick();
    expect(await width(drawer(editor))).toBe(260);

    const other = right(editor);
    await other.focus();
    await editor.page.keyboard.press('ArrowLeft');
    await expect(other).toHaveAttribute('aria-valuenow', '296');
    await editor.page.keyboard.press('End');
    expect(await width(inspector(editor))).toBe(560);
    await other.dblclick();
    expect(await width(inspector(editor))).toBe(280);
  });

  test('the widths survive a reload and garbage in storage is ignored', async () => {
    await dragBy(editor, left(editor), 100);
    await dragBy(editor, right(editor), -50);
    await editor.page.reload();
    await editor.page.getByTestId('rail:add').click();
    await expect(left(editor)).toHaveAttribute('aria-valuenow', '360');
    await expect(right(editor)).toHaveAttribute('aria-valuenow', '330');

    await editor.page.evaluate(() => {
      localStorage.setItem('msf-editor:left-width', 'wide');
      localStorage.setItem('msf-editor:right-width', '9999');
    });
    await editor.page.reload();
    await editor.page.getByTestId('rail:add').click();
    await expect(left(editor)).toHaveAttribute('aria-valuenow', '260');
    await expect(right(editor)).toHaveAttribute('aria-valuenow', '560');
  });

  test('the Fit zoom follows a resized panel and no text gets selected while dragging', async () => {
    const before = await scale(editor);
    const stage = await stageWidth(editor);
    await dragBy(editor, left(editor), 220);
    expect(await stageWidth(editor)).toBeLessThan(stage - 100);
    await expect.poll(() => scale(editor)).toBeLessThan(before);
    expect(await editor.page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
    await left(editor).dblclick();
    await expect.poll(() => scale(editor)).toBeCloseTo(before, 2);
  });

  test('a narrow window never squeezes the canvas below 320px', async () => {
    await editor.page.setViewportSize({ width: 900, height: 900 });
    await right(editor).focus();
    await editor.page.keyboard.press('End');
    await left(editor).focus();
    await editor.page.keyboard.press('End');
    await expect.poll(() => stageWidth(editor)).toBeGreaterThanOrEqual(320);
    await dragBy(editor, left(editor), 400);
    expect(await stageWidth(editor)).toBeGreaterThanOrEqual(320);
  });

  test('dragging a block from the side panel into the page still works', async () => {
    await dragBy(editor, left(editor), 60);
    const item = editor.page.locator('[data-testid="drawer-item:Text"]').first();
    const target = editor.canvas.locator('[data-puck-component="empty"]');
    await item.scrollIntoViewIfNeeded();
    const a = (await item.boundingBox())!;
    const b = (await target.boundingBox())!;
    const { page } = editor;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 + 20, { steps: 5 });
    await page.mouse.move(b.x + b.width / 2 - 5, b.y + b.height / 2 - 5, { steps: 30 });
    await page.waitForTimeout(300);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
    await page.waitForTimeout(300);
    await page.mouse.up();
    await expect(target.locator('> p')).toHaveCount(1);
  });
});
