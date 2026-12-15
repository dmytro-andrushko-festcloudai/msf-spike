import { expect, test, type Locator } from '@playwright/test';
import { openEditor, openSite, type Editor, type TreeNode } from './support/fixture';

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
  node('Stack', { id: 'from', children: [node('Text', { id: 'mover', text: 'mover' })] }),
  node('Stack', { id: 'to', children: [node('Text', { id: 'anchor', text: 'anchor' })] }),
  node('Stack', {
    id: 'adapt',
    padding: '0px',
    adaptive: { mobile: { padding: '11px' } },
    children: [node('Text', { id: 'adaptText', text: 'adapt' })],
  }),
];

const root = (editor: Editor, id: string) => editor.canvas.locator(`[data-puck-component="${id}"]`);
const width = (el: Locator) => el.evaluate((e) => e.getBoundingClientRect().width);

// Puck's drag-and-drop needs a slow pointer path with pauses to register the drop target.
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
const device = (editor: Editor, name: 'desktop' | 'tablet' | 'mobile') => editor.page.getByTestId(`device:${name}`);

test.describe('the native Puck shell', () => {
  let editor: Editor;
  test.beforeEach(async ({ page }) => {
    editor = await openEditor(page, TREE);
  });

  test('runs without an iframe', async () => {
    await expect(editor.page.locator('iframe')).toHaveCount(0);
    await expect(editor.page.locator('#preview-frame[data-puck-entry]')).toHaveCount(1);
  });

  test('the canvas wrapper is an msf inline-size container', async () => {
    await expect(editor.canvas).toHaveCSS('container-type', 'inline-size');
    await expect(editor.canvas).toHaveCSS('container-name', 'msf');
  });

  test('Stack children are direct DOM children of the Stack element, with no Puck wrapper', async () => {
    const kids = await root(editor, 'row1').evaluate((e) => [...e.children].map((c) => c.tagName));
    expect(kids).toEqual(['P', 'P']);
  });

  test('widthMode fill shares a row between its children', async () => {
    const [a, b, row] = await Promise.all([
      editor.canvas.locator('p', { hasText: 'fill one' }).evaluate((e) => e.getBoundingClientRect().width),
      editor.canvas.locator('p', { hasText: 'fill two' }).evaluate((e) => e.getBoundingClientRect().width),
      width(root(editor, 'row1')),
    ]);
    expect(Math.abs(a - b)).toBeLessThan(1);
    expect(Math.abs(a + b + 8 - row)).toBeLessThan(1);
  });

  test('clicking a block selects it, shows its fields and draws the selection overlay on it', async () => {
    const text = editor.canvas.locator('p', { hasText: 'fill one' });
    await text.click();
    await expect(editor.page.locator('[data-field="text"] textarea:visible')).toHaveValue('fill one');
    const overlay = editor.page.locator('[data-puck-overlay]').first();
    await expect(overlay).toBeVisible();
    const [o, t] = await Promise.all([overlay.boundingBox(), text.boundingBox()]);
    expect(Math.abs(o!.x - t!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(o!.y - t!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(o!.width - t!.width)).toBeLessThanOrEqual(1);
  });

  test('a block dragged from the drawer lands in an empty Stack', async () => {
    await drag(editor, drawerItem(editor, 'Text'), root(editor, 'empty'));
    await expect(root(editor, 'empty').locator('> p')).toHaveCount(1);
  });

  test('a block dragged between two Stacks moves', async () => {
    await drag(editor, editor.canvas.locator('p', { hasText: 'mover' }), editor.canvas.locator('p', { hasText: 'anchor' }));
    await expect(root(editor, 'to').locator('> p')).toHaveCount(2);
    await expect(root(editor, 'from').locator('> p')).toHaveCount(0);
  });

  test('the device switch resizes the canvas and the container queries answer to it', async () => {
    const padding = () => root(editor, 'adapt').evaluate((e) => getComputedStyle(e).paddingTop);
    expect(await editor.canvasWidth()).toBe(1280);
    expect(await padding()).toBe('0px');
    await device(editor, 'tablet').click();
    await expect.poll(() => editor.canvasWidth()).toBe(768);
    expect(await padding()).toBe('0px');
    await device(editor, 'mobile').click();
    await expect.poll(() => editor.canvasWidth()).toBe(390);
    await expect.poll(padding).toBe('11px');
    await device(editor, 'desktop').click();
    await expect.poll(() => editor.canvasWidth()).toBe(1280);
    await expect.poll(padding).toBe('0px');
  });

  test('the selection overlay follows the block across a device switch', async () => {
    const text = editor.canvas.locator('p', { hasText: 'adapt' });
    await text.click();
    await device(editor, 'mobile').click();
    await expect.poll(() => editor.canvasWidth()).toBe(390);
    const overlay = editor.page.locator('[data-puck-overlay]').first();
    await expect(overlay).toBeVisible();
    await expect
      .poll(async () => {
        const [o, t] = await Promise.all([overlay.boundingBox(), text.boundingBox()]);
        return Math.abs(o!.x - t!.x) + Math.abs(o!.y - t!.y) + Math.abs(o!.width - t!.width);
      })
      .toBeLessThanOrEqual(2);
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
    await editor.page.getByRole('tab', { name: 'Styles' }).click();
    await editor.page.locator('summary:visible', { hasText: 'Advanced' }).click();
    await editor.page.locator('[data-field="customCss"] textarea:visible').fill('color: rgb(0, 0, 255)');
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

const ID = (id: string) => `.b-${id}`;
const mark = (props: Record<string, unknown>) => ({ ...props, customCss: 'opacity: 1' });

const MEASURED: TreeNode[] = [
  node('Stack', { id: 'banner', as: 'header', children: [node('Text', { id: 'bannerText', text: 'Heading' })] }),
  node('Stack', mark({ id: 'topAuto', margin: '0 auto', padding: '10px', children: [node('Button', mark({ id: 'topBtn', label: 'Button', href: '/x' }))] })),
  node('Stack', mark({ id: 'topMax', maxWidth: '400px', margin: '0 auto', children: [node('Text', mark({ id: 'topMaxText', text: 'Narrow' }))] })),
  node('Stack', mark({ id: 'topA', margin: '20px 0', children: [node('Text', mark({ id: 'topAText', text: 'First' }))] })),
  node('Stack', mark({ id: 'topB', margin: '20px 0', children: [node('Text', mark({ id: 'topBText', text: 'Second' }))] })),
  node('Stack', mark({ id: 'topFill', widthMode: 'fill', children: [node('Text', mark({ id: 'topFillText', text: 'Full' }))] })),
  node('Stack', mark({
    id: 'rowBox',
    direction: 'row',
    gap: '8px',
    children: [
      node('Stack', mark({ id: 'rowHug', children: [node('Text', mark({ id: 'rowHugText', text: 'hug' }))] })),
      node('Stack', mark({ id: 'rowFill', widthMode: 'fill', children: [node('Text', mark({ id: 'rowFillText', text: 'fill' }))] })),
    ],
  })),
  node('Stack', mark({ id: 'emptyOne', children: [] })),
  node('Stack', { id: 'foot', as: 'footer', margin: 'auto 0 0', children: [node('Text', { id: 'footText', text: 'c 2026' })] }),
];
const MEASURED_IDS = ['topAuto', 'topBtn', 'topMax', 'topMaxText', 'topA', 'topB', 'topFill', 'rowBox', 'rowHug', 'rowFill', 'rowFillText'];

async function boxes(scope: Locator | import('@playwright/test').Page, ids: string[]) {
  const out: Record<string, number[]> = {};
  const origin = await scope.locator(ID('topA')).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return [r.x, r.y];
  });
  for (const id of ids) {
    out[id] = await scope.locator(ID(id)).evaluate((e, [ox, oy]) => {
      const r = e.getBoundingClientRect();
      return [r.x - ox!, r.y - oy!, r.width, r.height];
    }, origin as [number, number]);
  }
  return out;
}

test.describe('top-level nodes lay out as on the site', () => {
  for (const [name, button] of [['desktop', 1280], ['tablet', 768], ['mobile', 390]] as const) {
    test(`geometry at ${name} (${button}px) is within 1px of the site`, async ({ page }) => {
      const open = await openEditor(page, MEASURED);
      if (name !== 'desktop') await device(open, name).click();
      await expect.poll(() => open.canvasWidth()).toBe(button);
      const site = await openSite(page, MEASURED, button);
      const onSite = await boxes(site, MEASURED_IDS);
      const onCanvas = await boxes(open.canvas, MEASURED_IDS);
      for (const id of MEASURED_IDS) {
        onSite[id]!.forEach((v, i) => expect(Math.abs(v - onCanvas[id]![i]!), `${id}[${i}] site ${v} canvas ${onCanvas[id]![i]}`).toBeLessThanOrEqual(1));
      }
    });
  }

  test('a footer is pushed to the bottom of the page, as on the site', async ({ page }) => {
    const open = await openEditor(page, MEASURED.slice(-1));
    const [footer, wrapper] = await Promise.all([open.canvas.locator('footer').evaluate((e) => e.getBoundingClientRect().bottom), open.canvas.evaluate((e) => e.getBoundingClientRect().bottom)]);
    expect(Math.abs(footer - wrapper)).toBeLessThanOrEqual(1);
    expect(footer).toBeGreaterThan(500);
  });

  // Meta4 low-code styles every Puck root zone on the page, the nested canvas included (app-theme-provider.tsx)
  test('a host rule for Puck root zones does not shrink the blocks to their content', async ({ page }) => {
    const open = await openEditor(page, MEASURED);
    await page.addStyleTag({ content: '[class*="DropZone--isRootZone"] { align-items: flex-start; display: flex; flex-direction: column; }' });
    const site = await openSite(page, MEASURED, 1280);
    const onSite = await boxes(site, MEASURED_IDS);
    const onCanvas = await boxes(open.canvas, MEASURED_IDS);
    for (const id of MEASURED_IDS) expect(Math.abs(onSite[id]![2]! - onCanvas[id]![2]!), `${id} width`).toBeLessThanOrEqual(1);
    const footer = await open.canvas.locator('footer').evaluate((e) => e.getBoundingClientRect().width);
    expect(footer).toBe(1280);
  });

  test('text and buttons keep the site typography under the host CssBaseline', async ({ page }) => {
    const tree = [node('Stack', { id: 'typo', children: [node('Text', { id: 'ttext', text: 'Typography', variant: 'h2' }), node('Button', { id: 'tbtn', label: 'Press', href: '/x' })] })];
    const open = await openEditor(page, tree);
    const site = await openSite(page, tree, 1280);
    const read = (scope: Locator | import('@playwright/test').Page) =>
      Promise.all([scope.locator('h2').first(), scope.locator('a', { hasText: 'Press' })].map((l) =>
        l.evaluate((e) => {
          const c = getComputedStyle(e);
          return [c.fontFamily, c.fontSize, c.fontWeight, c.lineHeight, c.color, c.letterSpacing];
        }),
      ));
    expect(await read(open.canvas)).toEqual(await read(site));
  });

  test('an empty Stack keeps a drop target of at least 48px', async ({ page }) => {
    const open = await openEditor(page, MEASURED);
    const [, , , height] = (await boxes(open.canvas, ['emptyOne'])).emptyOne!;
    expect(height).toBeGreaterThanOrEqual(48);
  });
});
