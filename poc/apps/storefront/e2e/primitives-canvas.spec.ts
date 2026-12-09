import { expect, test, type FrameLocator } from '@playwright/test';
import { openEditor, type EditorHandle, type TreeNode } from './support/canvas-fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [
  node('Stack', {
    id: 'row1',
    direction: 'row',
    gap: '8px',
    children: [
      node('Text', { id: 'tfill', text: 'fill one', widthMode: 'fill' }),
      node('Text', { id: 'tfill2', text: 'fill two', widthMode: 'fill' }),
    ],
  }),
  node('Stack', {
    id: 'padstack',
    children: [
      node('Button', { id: 'btnpad', label: 'pad', href: '/x', size: 'md', padding: '3px' }),
      node('Button', { id: 'btnmod', label: 'mod', href: '/x', size: 'md' }),
    ],
  }),
  node('Stack', {
    id: 'parentcss',
    customCss: '& > * { display: block }',
    children: [node('Text', { id: 'tcss', text: 'styled', customCss: 'color: rgb(255, 0, 0)' })],
  }),
  node('Stack', { id: 'empty', children: [] }),
];

const root = (canvas: FrameLocator, id: string) => canvas.locator(`[data-puck-component="${id}"]`);
const width = (el: ReturnType<typeof root>) => el.evaluate((e) => e.getBoundingClientRect().width);

let editor: EditorHandle;

test.describe('primitives on the editor canvas', () => {
  test.beforeEach(async ({ page }) => {
    editor = await openEditor(page, 'prim-canvas', TREE);
  });

  test('Stack children are direct DOM children of the Stack element, with no Puck wrapper', async () => {
    const kids = await root(editor.canvas, 'row1').evaluate((e) => [...e.children].map((c) => c.tagName));
    expect(kids).toEqual(['P', 'P']);
  });

  test('widthMode fill shares a row between its children', async () => {
    const [a, b, row] = await Promise.all([
      editor.canvas.locator('p', { hasText: 'fill one' }).evaluate((e) => e.getBoundingClientRect().width),
      editor.canvas.locator('p', { hasText: 'fill two' }).evaluate((e) => e.getBoundingClientRect().width),
      width(root(editor.canvas, 'row1')),
    ]);
    expect(Math.abs(a - b)).toBeLessThan(1);
    expect(Math.abs(a + b + 8 - row)).toBeLessThan(1);
  });

  test('clicking a block selects it and shows its fields', async () => {
    await editor.canvas.locator('p', { hasText: 'fill one' }).click();
    await expect(editor.ui.locator('textarea[name="text"]:visible')).toHaveValue('fill one');
  });

  test('a block dragged from the drawer lands in an empty Stack', async () => {
    const item = editor.ui.locator('[data-testid="drawer-item:Text"]').first();
    const from = (await item.boundingBox())!;
    const to = (await root(editor.canvas, 'empty').boundingBox())!;
    const { page } = editor;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 40, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2 - 5, to.y + to.height / 2 - 5, { steps: 30 });
    await page.waitForTimeout(300);
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
    await page.waitForTimeout(300);
    await page.mouse.up();
    await expect(root(editor.canvas, 'empty').locator('> p')).toHaveCount(1);
  });

  test('an atom beats the module padding of a Button', async () => {
    const padding = (label: string) =>
      editor.canvas.locator('a', { hasText: label }).evaluate((e) => {
        const c = getComputedStyle(e);
        return [c.paddingTop, c.paddingLeft];
      });
    expect(await padding('pad')).toEqual(['3px', '3px']);
    expect(await padding('mod')).not.toEqual(['3px', '3px']);
  });

  test('an edited customCss applies and the old rule is gone', async () => {
    const text = editor.canvas.locator('p', { hasText: 'styled' });
    await expect(text).toHaveCSS('color', 'rgb(255, 0, 0)');
    await text.click();
    await editor.ui.locator('textarea[name="customCss"]:visible').fill('color: rgb(0, 0, 255)');
    await expect(text).toHaveCSS('color', 'rgb(0, 0, 255)');
    // Playwright's text filters skip <style> contents, so count the rules in the page itself.
    const rules = () => editor.canvas.locator('style').evaluateAll((els) => els.map((e) => e.textContent ?? '').filter((t) => t.includes('.b-tcss')));
    await expect.poll(async () => (await rules()).length).toBe(1);
    expect((await rules())[0]).toContain('rgb(0, 0, 255)');
    expect((await rules())[0]).not.toContain('rgb(255, 0, 0)');
  });

  test('a stray <style> next to a node stays hidden when a parent shows its children as blocks', async () => {
    const style = editor.canvas.locator('[data-puck-component="parentcss"] > style');
    await expect(style).toHaveCount(1);
    await expect(style).toHaveCSS('display', 'none');
  });
});
