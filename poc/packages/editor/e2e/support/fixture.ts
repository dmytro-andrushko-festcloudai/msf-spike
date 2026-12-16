import { expect, type Locator, type Page } from '@playwright/test';

// The Vite harness (a plain React 19 page with MUI's CssBaseline) serves PuckEditorShell here.
const BASE = process.env.EDITOR_HARNESS_URL ?? 'http://127.0.0.1:3114/';

export interface TreeNode {
  type: string;
  props: { id: string; children?: TreeNode[] } & Record<string, unknown>;
}

export interface Editor {
  page: Page;
  /** The canvas page wrapper: the `msf` container the blocks' container queries measure. */
  canvas: Locator;
  canvasWidth(): Promise<number>;
}

/** `'all'` makes the harness build every section, primitive variant and legacy block itself. */
export type Tree = TreeNode[] | 'all';

/**
 * `query` is passed to the harness page, for example `?host=scoped`.
 * `zoom: 'actual'` (the default) sets the canvas zoom to 100%, so rects equal layout pixels; `'auto'` keeps the fit-to-panel zoom.
 */
export async function openEditor(page: Page, tree: Tree, query = '', zoom: 'actual' | 'auto' = 'actual'): Promise<Editor> {
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.addInitScript((t) => ((window as unknown as { __tree: unknown }).__tree = t), tree);
  await page.goto(`${BASE}${query}`);
  const canvas = page.locator('.msf-canvas');
  await expect(canvas.locator(tree === 'all' || tree.length > 0 ? '[data-puck-component]' : '[data-puck-dropzone]').filter({ visible: true }).first()).toBeVisible();
  // The block drawer is closed until asked for
  await page.getByTestId('rail:add').click();
  if (zoom === 'actual') {
    await page.getByTestId('zoom:select').selectOption('1');
    await expect(canvas.locator('xpath=ancestor::*[@data-testid="canvas-zoom"]')).toHaveAttribute('data-scale', '1');
  }
  return { page, canvas, canvasWidth: () => canvas.evaluate((e) => e.getBoundingClientRect().width) };
}

export async function openSite(page: Page, tree: Tree, width: number, height = 900, query = ''): Promise<Page> {
  const site = await page.context().newPage();
  await site.setViewportSize({ width, height });
  await site.addInitScript((t) => ((window as unknown as { __tree: unknown }).__tree = t), tree);
  await site.goto(`${BASE}?mode=site${query}`);
  return site;
}

/** Picks an option in a list of the panel: opens the field's list and clicks the option with this name. */
export async function choose(field: Locator, name: string): Promise<void> {
  await field.getByRole('combobox').click();
  await field.page().getByRole('listbox').getByRole('option', { name, exact: true }).click();
}

/** The names of the options a list of the panel offers; the list is closed again afterwards. */
export async function optionsOf(field: Locator): Promise<string[]> {
  const page = field.page();
  await field.getByRole('combobox').click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  const names = await list.getByRole('option').allTextContents();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  return names;
}
