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

export async function openEditor(page: Page, tree: TreeNode[]): Promise<Editor> {
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.addInitScript((t) => ((window as unknown as { __tree: unknown }).__tree = t), tree);
  await page.goto(BASE);
  const canvas = page.locator('.msf-canvas');
  await expect(canvas.locator(tree.length > 0 ? '[data-puck-component]' : '[data-puck-dropzone]').first()).toBeVisible();
  return { page, canvas, canvasWidth: () => canvas.evaluate((e) => e.getBoundingClientRect().width) };
}

export async function openSite(page: Page, tree: TreeNode[], width: number, height = 900): Promise<Page> {
  const site = await page.context().newPage();
  await site.setViewportSize({ width, height });
  await site.addInitScript((t) => ((window as unknown as { __tree: unknown }).__tree = t), tree);
  await site.goto(`${BASE}?mode=site`);
  return site;
}
