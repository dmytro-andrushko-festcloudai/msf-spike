import { expect, test, type FrameLocator } from '@playwright/test';
import { BLOCK_TYPES, PRIMITIVE_TYPES, SECTION_TYPES, blockDefinitions } from '@poc/block-schema';
import { openEditor, openSite, type EditorHandle, type TreeNode } from './support/canvas-fixture';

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

// Puck's drag-and-drop needs a slow pointer path with pauses to register the drop target.
async function dragFromDrawer(editor: EditorHandle, type: string, target: ReturnType<typeof root>) {
  const item = editor.ui.locator(`[data-testid="drawer-item:${type}"]`).first();
  const from = (await item.boundingBox())!;
  const to = (await target.boundingBox())!;
  const { page } = editor;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2 - 5, to.y + to.height / 2 - 5, { steps: 30 });
  await page.waitForTimeout(300);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.waitForTimeout(300);
  await page.mouse.up();
}

const rail = (editor: EditorHandle) => editor.ui.locator('[class*="Nav-list"] > li:visible');
const openTab = (editor: EditorHandle, label: string) => rail(editor).filter({ hasText: new RegExp(`^${label}$`) }).click();
const canvasIds = (editor: EditorHandle) => editor.canvas.locator('[data-puck-component]').evaluateAll((els) => els.map((e) => e.getAttribute('data-puck-component')!));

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
    await expect(editor.ui.locator('[data-field="text"] textarea:visible')).toHaveValue('fill one');
  });

  test('a block dragged from the drawer lands in an empty Stack', async () => {
    await dragFromDrawer(editor, 'Text', root(editor.canvas, 'empty'));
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
    await editor.ui.locator('summary:visible', { hasText: 'Додатково' }).click();
    await editor.ui.locator('[data-field="customCss"] textarea:visible').fill('color: rgb(0, 0, 255)');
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
// Every node carries a customCss so the same `.b-<id>` class finds it on the site and on the canvas.
const mark = (props: Record<string, unknown>) => ({ ...props, customCss: 'opacity: 1' });

const MEASURED: TreeNode[] = [
  node('Stack', mark({
    id: 'page',
    widthMode: 'fill',
    gap: '12px',
    children: [
      node('Stack', mark({ id: 'hug', children: [node('Text', mark({ id: 'hugText', text: 'Коротко' }))] })),
      node('Stack', mark({
        id: 'colBox',
        widthMode: 'fill',
        padding: '8px',
        children: [node('Stack', mark({ id: 'hugInCol', children: [node('Text', mark({ id: 'hugInColText', text: 'Hi' }))] }))],
      })),
      node('Stack', mark({ id: 'auto', widthMode: 'fill', margin: '0 auto', children: [node('Text', mark({ id: 'autoText', text: 'Центр' }))] })),
      node('Stack', mark({ id: 'fixedBox', widthMode: 'fixed', width: '200px', heightMode: 'fixed', height: '60px', children: [node('Text', mark({ id: 'fixedText', text: 'Фікс' }))] })),
      node('Stack', mark({ id: 'fill', widthMode: 'fill', children: [node('Text', mark({ id: 'fillText', text: 'На всю ширину' }))] })),
      node('Stack', mark({
        id: 'nested1',
        children: [node('Stack', mark({ id: 'nested2', children: [node('Text', mark({ id: 'nestedText', text: 'Вкладений' }))] }))],
      })),
      node('Stack', mark({
        id: 'rowBox',
        direction: 'row',
        gap: '8px',
        children: [
          node('Stack', mark({ id: 'rowHug', children: [node('Text', mark({ id: 'rowHugText', text: 'hug' }))] })),
          node('Stack', mark({ id: 'rowFill', widthMode: 'fill', children: [node('Text', mark({ id: 'rowFillText', text: 'fill' }))] })),
        ],
      })),
    ],
  })),
];

const MEASURED_IDS = ['page', 'hug', 'hugText', 'colBox', 'hugInCol', 'hugInColText', 'auto', 'autoText', 'fixedBox', 'fixedText', 'fill', 'fillText', 'nested1', 'nested2', 'nestedText', 'rowBox', 'rowHug', 'rowHugText', 'rowFill', 'rowFillText'];

async function boxes(frame: { locator(selector: string): ReturnType<FrameLocator['locator']> }, ids: string[]) {
  const out: Record<string, number[]> = {};
  const origin = await frame.locator(ID('page')).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return [r.x, r.y];
  });
  for (const id of ids) {
    out[id] = await frame.locator(ID(id)).evaluate((e, [ox, oy]) => {
      const r = e.getBoundingClientRect();
      return [r.x - ox!, r.y - oy!, r.width, r.height];
    }, origin as [number, number]);
  }
  return out;
}

test.describe('hug-width Stacks on the canvas and on the site', () => {
  for (const target of [1280, 500]) {
    test(`geometry matches within 1px at a ${target}px canvas`, async ({ page }) => {
      const open = await openEditor(page, 'prim-measure', MEASURED, target);
      const width = await open.canvasWidth();
      const site = await openSite(page, 'prim-measure', MEASURED, width);
      const onSite = await boxes(site, MEASURED_IDS);
      const onCanvas = await boxes(open.canvas, MEASURED_IDS);
      for (const id of MEASURED_IDS) {
        onSite[id]!.forEach((v, i) => expect(Math.abs(v - onCanvas[id]![i]!), `${id}[${i}] site ${v} canvas ${onCanvas[id]![i]} at ${width}px`).toBeLessThanOrEqual(1));
      }
    });
  }

  test('an empty Stack keeps a drop target of at least 48px', async ({ page }) => {
    const tree = [node('Stack', mark({ id: 'page', children: [node('Stack', mark({ id: 'emptyOne', children: [] }))] }))];
    const open = await openEditor(page, 'prim-measure-empty', tree, 1280);
    const [, , , height] = (await boxes(open.canvas, ['emptyOne'])).emptyOne!;
    expect(height).toBeGreaterThanOrEqual(48);
  });
});

const TOP: TreeNode[] = [
  node('Banner', { id: 'banner', title: 'Заголовок', ctaLabel: 'Каталог', ctaHref: '/catalog' }),
  node('Stack', mark({ id: 'topAuto', margin: '0 auto', padding: '10px', children: [node('Button', mark({ id: 'topBtn', label: 'Кнопка', href: '/x' }))] })),
  node('Stack', mark({ id: 'topMax', maxWidth: '400px', margin: '0 auto', children: [node('Text', mark({ id: 'topMaxText', text: 'Вузький' }))] })),
  node('Stack', mark({ id: 'topA', margin: '20px 0', children: [node('Text', mark({ id: 'topAText', text: 'Перший' }))] })),
  node('Stack', mark({ id: 'topB', margin: '20px 0', children: [node('Text', mark({ id: 'topBText', text: 'Другий' }))] })),
  node('Stack', mark({ id: 'topFill', widthMode: 'fill', children: [node('Text', mark({ id: 'topFillText', text: 'Повна' }))] })),
  node('Footer', { id: 'footer', copyright: '© Тест', links: [] }),
];
const TOP_BOXES: Record<string, string> = {
  banner: 'section[class*="banner"]',
  footer: 'footer',
  ...Object.fromEntries(['topAuto', 'topBtn', 'topMax', 'topA', 'topB', 'topFill'].map((id) => [id, ID(id)])),
};
const SHORT: TreeNode[] = [
  node('Stack', mark({ id: 'shortText', children: [node('Text', mark({ id: 'shortTextT', text: 'Коротка сторінка' }))] })),
  node('Footer', { id: 'footer', copyright: '© Тест', links: [] }),
];
const SHORT_BOXES: Record<string, string> = { page: '.theme-root', shortText: ID('shortText'), footer: 'footer' };

const FOOTER_STACK: TreeNode[] = [
  node('Stack', mark({
    id: 'fpage',
    gap: '8px',
    children: [
      node('Text', mark({ id: 'fhead', text: 'Заголовок' })),
      node('Stack', mark({ id: 'ffoot', as: 'footer', children: [node('Text', mark({ id: 'ffootText', text: 'Низ' }))] })),
    ],
  })),
];
const FOOTER_STACK_BOXES: Record<string, string> = Object.fromEntries(['fpage', 'fhead', 'ffoot'].map((id) => [id, ID(id)]));
const THREE: TreeNode[] = ['one', 'two', 'three'].map((id) => node('Stack', mark({ id, children: [node('Text', mark({ id: `${id}T`, text: id }))] })));
const THREE_BOXES: Record<string, string> = Object.fromEntries(['one', 'two', 'three'].map((id) => [id, ID(id)]));

async function boxesOf(frame: { locator(selector: string): ReturnType<FrameLocator['locator']> }, selectors: Record<string, string>) {
  const origin = await frame.locator('.theme-root').evaluate((e) => {
    const r = e.getBoundingClientRect();
    return [r.x, r.y];
  });
  const out: Record<string, number[]> = {};
  for (const [name, selector] of Object.entries(selectors)) {
    out[name] = await frame.locator(selector).first().evaluate((e, [ox, oy]) => {
      const r = e.getBoundingClientRect();
      return [r.x - ox!, r.y - oy!, r.width, r.height];
    }, origin as [number, number]);
  }
  return out;
}

test.describe('top-level nodes lay out as on the site', () => {
  for (const [name, tree, selectors] of [
    ['margins, auto margins, hug and legacy blocks', TOP, TOP_BOXES],
    ['a short page ending with a Footer', SHORT, SHORT_BOXES],
    ['a page Stack that contains a footer element', FOOTER_STACK, FOOTER_STACK_BOXES],
    ['three top-level Stacks', THREE, THREE_BOXES],
  ] as const) {
    for (const target of [1280, 768, 500, 390]) {
      test(`${name}: within 1px at ${target}px`, async ({ page }) => {
        const open = await openEditor(page, 'prim-top', tree as TreeNode[], target);
        const width = await open.canvasWidth();
        const site = await openSite(page, 'prim-top', tree as TreeNode[], width, await open.canvasHeight());
        const onSite = await boxesOf(site, selectors);
        const onCanvas = await boxesOf(open.canvas, selectors);
        for (const id of Object.keys(selectors)) {
          onSite[id]!.forEach((v, i) => expect(Math.abs(v - onCanvas[id]![i]!), `${id}[${i}] site ${v} canvas ${onCanvas[id]![i]} at ${width}px`).toBeLessThanOrEqual(1));
        }
      });
    }
  }
});

const SECTION_NAMES = SECTION_TYPES.map((t) => blockDefinitions[t].label);

test.describe('the sections tab', () => {
  test.beforeEach(async ({ page }) => {
    editor = await openEditor(page, 'prim-sections', [
      node('Stack', { id: 'e1', children: [] }),
      node('Stack', { id: 'e2', children: [] }),
    ]);
  });

  test('the rail shows Blocks, Секції, Outline in this order', async () => {
    await expect(rail(editor)).toHaveText(['Blocks', 'Секції', 'Outline']);
  });

  test('the Blocks tab lists elements and blocks but no section', async () => {
    await expect(editor.ui.locator('[data-testid^="drawer-item:"]:visible')).toHaveCount(PRIMITIVE_TYPES.length + BLOCK_TYPES.length);
    // Hidden copies of the other tabs stay in the DOM, so only visible cards count.
    for (const type of SECTION_TYPES) await expect(editor.ui.locator(`[data-testid="drawer-item:${type}"]:visible`)).toHaveCount(0);
    await expect(editor.ui.locator('[data-puck-drawer-item]:visible', { hasText: SECTION_NAMES[0] })).toHaveCount(0);
  });

  test('the Секції tab lists six section cards with Ukrainian labels and no broken image', async () => {
    await openTab(editor, 'Секції');
    const items = editor.ui.locator('[data-testid^="drawer-item:"]:visible');
    await expect(items).toHaveCount(6);
    await expect(items.locator('[class*="DrawerItem-name"]')).toHaveText(SECTION_NAMES);
    await expect(items.locator('img')).toHaveCount(0);
  });

  test('two dragged HeroSections get distinct ids and the Outline shows their tree', async () => {
    await openTab(editor, 'Секції');
    await dragFromDrawer(editor, 'HeroSection', root(editor.canvas, 'e1'));
    await expect(root(editor.canvas, 'e1').locator('[data-puck-component]').first()).toBeVisible();
    const afterOne = await canvasIds(editor);
    await dragFromDrawer(editor, 'HeroSection', root(editor.canvas, 'e2'));
    await expect.poll(async () => (await canvasIds(editor)).length).toBe(afterOne.length + (afterOne.length - 2));
    const ids = await canvasIds(editor);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id))).toBe(true);

    await openTab(editor, 'Outline');
    const layers = editor.ui.locator('[data-puck-layer-tree-id]');
    await expect(layers).toHaveCount(4);
    const heroLayer = layers.filter({ hasText: SECTION_NAMES[0] }).first();
    await heroLayer.locator('button[aria-label="Expand"]').first().click();
    await expect.poll(() => layers.count()).toBeGreaterThan(4);
    const shown = await layers.evaluateAll((els) => els.map((e) => e.getAttribute('data-puck-layer-tree-id')!));
    expect(new Set(shown).size).toBe(shown.length);
    for (const id of shown) expect(ids).toContain(id);
  });

  test('a section dropped onto the empty page lands at the top level', async ({ page }) => {
    const empty = await openEditor(page, 'prim-sections-empty', []);
    await openTab(empty, 'Секції');
    await dragFromDrawer(empty, 'CtaSection', empty.canvas.locator('[data-puck-dropzone]').first());
    await expect(empty.canvas.locator('[data-puck-component]').first()).toBeVisible();
    const ids = await canvasIds(empty);
    expect(ids.length).toBeGreaterThan(1);
    expect(await empty.canvas.locator('.theme-root > [data-puck-dropzone] > [data-puck-component]').count()).toBe(1);
  });

  test('a section keeps the device switch and the style panel working', async () => {
    await openTab(editor, 'Секції');
    await dragFromDrawer(editor, 'HeroSection', root(editor.canvas, 'e1'));
    const hero = root(editor.canvas, 'e1').locator('[data-puck-component]').first();
    await expect(hero).toBeVisible();
    await hero.click({ position: { x: 4, y: 4 } });
    await expect(editor.ui.locator('summary:visible', { hasText: 'Відступи' })).toBeVisible();
    await editor.ui.getByTestId('device:tablet').click();
    await expect.poll(() => editor.canvasWidth()).toBe(768);
    await editor.ui.getByTestId('device:desktop').click();
    await expect.poll(() => editor.canvasWidth()).toBe(1280);
  });
});
