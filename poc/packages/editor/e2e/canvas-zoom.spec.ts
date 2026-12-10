import { expect, test, type Locator } from '@playwright/test';
import { openEditor, type Editor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [
  node('Stack', { id: 'outer', padding: '24px', children: [node('Stack', { id: 'inner', padding: '16px', children: [node('Text', { id: 'nested', text: 'nested text' })] })] }),
  node('Stack', { id: 'empty', children: [] }),
  node('Stack', { id: 'from', children: [node('Text', { id: 'mover', text: 'mover' })] }),
  node('Stack', { id: 'to', children: [node('Text', { id: 'anchor', text: 'anchor' })] }),
  node('Stack', {
    id: 'adapt',
    padding: '0px',
    adaptive: { mobile: { padding: '11px' } },
    children: [node('Text', { id: 'adaptText', text: 'adapt' })],
  }),
  ...Array.from({ length: 12 }, (_, i) => node('Stack', { id: `tall${i}`, padding: '60px', children: [node('Text', { id: `tallText${i}`, text: `tall ${i}` })] })),
];

const zoom = (editor: Editor) => editor.page.getByTestId('canvas-zoom');
const scale = async (editor: Editor) => Number(await zoom(editor).getAttribute('data-scale'));
const label = (editor: Editor) => editor.page.getByTestId('zoom:label');
const device = (editor: Editor, name: 'desktop' | 'tablet' | 'mobile') => editor.page.getByTestId(`device:${name}`);
const root = (editor: Editor, id: string) => editor.canvas.locator(`[data-puck-component="${id}"]`);
const scroller = (editor: Editor) => editor.page.locator('#puck-canvas-root');

async function zoomTo(editor: Editor, percent: number) {
  for (let i = 0; i < 12 && (await label(editor)).textContent !== `${percent}%`; i++) {
    const current = await scale(editor);
    await editor.page.getByTestId(current * 100 > percent ? 'zoom:out' : 'zoom:in').click();
  }
  await expect(label(editor)).toHaveText(`${percent}%`);
}

async function drag(editor: Editor, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  const { page } = editor;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 + 20, { steps: 5 });
  await page.mouse.move(b.x + b.width / 2 - 5, b.y + b.height / 2 - 5, { steps: 30 });
  await page.waitForTimeout(300);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.waitForTimeout(300);
  await page.mouse.up();
}

const drawerItem = (editor: Editor, type: string) => editor.page.locator(`[data-testid="drawer-item:${type}"]`).first();

async function expectOverlayOn(editor: Editor, target: Locator) {
  const overlay = editor.page.locator('[data-puck-overlay]').first();
  await expect(overlay).toBeVisible();
  await expect
    .poll(async () => {
      const [o, t] = await Promise.all([overlay.boundingBox(), target.boundingBox()]);
      return Math.max(Math.abs(o!.x - t!.x), Math.abs(o!.y - t!.y), Math.abs(o!.width - t!.width), Math.abs(o!.height - t!.height));
    })
    .toBeLessThanOrEqual(2);
}

test.describe('canvas zoom', () => {
  let editor: Editor;
  test.beforeEach(async ({ page }) => {
    editor = await openEditor(page, TREE, '', 'auto');
    await expect.poll(() => scale(editor)).toBeLessThan(1);
  });

  test('desktop fits the panel: scale below 1, no horizontal scrollbar, the container keeps its 1280px', async () => {
    const s = await scale(editor);
    expect(s).toBeGreaterThan(0.5);
    const { client, scrollW, outerW, panel } = await scroller(editor).evaluate((el) => ({
      client: el.clientWidth,
      scrollW: el.scrollWidth,
      outerW: el.querySelector('[data-testid="canvas-zoom"]')!.getBoundingClientRect().width,
      panel: el.getBoundingClientRect().width,
    }));
    expect(panel).toBeLessThan(1280);
    expect(scrollW).toBeLessThanOrEqual(client);
    expect(outerW).toBeLessThanOrEqual(client + 0.5);
    expect(outerW).toBeGreaterThan(client - 2);
    expect(await editor.canvas.evaluate((e) => (e as HTMLElement).offsetWidth)).toBe(1280);
    expect(await editor.canvas.evaluate((e) => getComputedStyle(e).transform)).toBe('none');
    await expect(label(editor)).toHaveText(`${Math.round(s * 100)}%`);
  });

  test('the auto scale follows the panel width', async () => {
    const before = await scale(editor);
    await editor.page.setViewportSize({ width: 1500, height: 1000 });
    await expect.poll(() => scale(editor)).toBeLessThan(before - 0.1);
    await editor.page.setViewportSize({ width: 2500, height: 1000 });
    await expect.poll(() => scale(editor)).toBe(1);
    await expect(editor.page.locator('[data-testid="canvas-zoom"]')).toHaveCSS('width', '1280px');
  });

  test('phone stays at 100% and the mobile container query still answers', async () => {
    await device(editor, 'mobile').click();
    await expect.poll(() => scale(editor)).toBe(1);
    await expect(label(editor)).toHaveText('100%');
    expect(await editor.canvas.evaluate((e) => (e as HTMLElement).offsetWidth)).toBe(390);
    await expect.poll(() => root(editor, 'adapt').evaluate((e) => getComputedStyle(e).paddingTop)).toBe('11px');
    await device(editor, 'desktop').click();
    await expect.poll(() => scale(editor)).toBeLessThan(1);
    await expect.poll(() => root(editor, 'adapt').evaluate((e) => getComputedStyle(e).paddingTop)).toBe('0px');
  });

  test('tablet fits when the panel is narrower than 768px', async () => {
    await editor.page.setViewportSize({ width: 1400, height: 1000 });
    await device(editor, 'tablet').click();
    await expect.poll(() => scale(editor)).toBeLessThan(1);
    expect(await editor.canvas.evaluate((e) => (e as HTMLElement).offsetWidth)).toBe(768);
    expect(await scroller(editor).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test('zoom out and in change the scale and the label; Auto returns to the fit', async () => {
    const fit = await scale(editor);
    await editor.page.getByTestId('zoom:out').click();
    const smaller = await scale(editor);
    expect(smaller).toBeLessThan(fit);
    await expect(label(editor)).toHaveText(`${Math.round(smaller * 100)}%`);
    await editor.page.getByTestId('zoom:in').click();
    await editor.page.getByTestId('zoom:in').click();
    expect(await scale(editor)).toBeGreaterThan(fit);
    await expect(editor.page.getByTestId('zoom:auto')).toHaveAttribute('aria-pressed', 'false');
    await editor.page.getByTestId('zoom:auto').click();
    expect(await scale(editor)).toBeCloseTo(fit, 3);
    await expect(editor.page.getByTestId('zoom:auto')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a manual zoom survives a panel resize and resets to auto on a device switch', async () => {
    await zoomTo(editor, 50);
    await editor.page.setViewportSize({ width: 1500, height: 1000 });
    await editor.page.waitForTimeout(300);
    expect(await scale(editor)).toBe(0.5);
    await device(editor, 'tablet').click();
    await expect(editor.page.getByTestId('zoom:auto')).toHaveAttribute('aria-pressed', 'true');
  });

  test('at 50% the canvas has no horizontal scroll and the container keeps its width', async () => {
    await zoomTo(editor, 50);
    expect(await scroller(editor).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await editor.canvas.evaluate((e) => (e as HTMLElement).offsetWidth)).toBe(1280);
    const outer = await zoom(editor).boundingBox();
    expect(Math.abs(outer!.width - 640)).toBeLessThanOrEqual(1);
  });

  for (const percent of [50, 'auto'] as const) {
    test(`a nested element is selected by a click at ${percent === 50 ? '50%' : 'the auto scale'} and the overlay matches its box`, async () => {
      if (percent === 50) await zoomTo(editor, 50);
      else await editor.page.setViewportSize({ width: 1500, height: 1000 });
      const text = editor.canvas.locator('p', { hasText: 'nested text' });
      await text.click();
      await expect(editor.page.locator('[data-field="text"] textarea:visible')).toHaveValue('nested text');
      await expectOverlayOn(editor, text);
      const box = (await text.boundingBox())!;
      expect(box.width).toBeLessThan(600);
    });
  }

  test('at 50% hovering an element draws the outline on it', async () => {
    await zoomTo(editor, 50);
    const stack = root(editor, 'inner');
    await stack.hover({ position: { x: 4, y: 4 } });
    await expectOverlayOn(editor, stack);
  });

  test('at 50% the overlay follows the block after the canvas scrolls', async () => {
    await zoomTo(editor, 50);
    const last = editor.canvas.locator('p', { hasText: 'tall 11' });
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await expect.poll(() => scroller(editor).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expectOverlayOn(editor, last);
  });

  test('at 50% a block dragged from the drawer lands in an empty Stack', async () => {
    await zoomTo(editor, 50);
    await drag(editor, drawerItem(editor, 'Text'), root(editor, 'empty'));
    await expect(root(editor, 'empty').locator('> p')).toHaveCount(1);
  });

  test('at 50% a block dragged between two Stacks moves', async () => {
    await zoomTo(editor, 50);
    await drag(editor, editor.canvas.locator('p', { hasText: 'mover' }), editor.canvas.locator('p', { hasText: 'anchor' }));
    await expect(root(editor, 'to').locator('> p')).toHaveCount(2);
    await expect(root(editor, 'from').locator('> p')).toHaveCount(0);
  });

  test('at the auto scale a block dragged from the drawer lands in an empty Stack', async () => {
    await drag(editor, drawerItem(editor, 'Text'), root(editor, 'empty'));
    await expect(root(editor, 'empty').locator('> p')).toHaveCount(1);
  });
});
