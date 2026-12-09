import { expect, type FrameLocator, type Page } from '@playwright/test';
import { signToken } from '../../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const HARNESS = 'http://127.0.0.1:3101';
const STORE = 'store-a';

export interface TreeNode {
  type: string;
  props: { id: string; children?: TreeNode[] } & Record<string, unknown>;
}

export interface EditorHandle {
  // The editor chrome (sidebar, drawer, header) and the canvas iframe inside it.
  ui: Page | FrameLocator;
  canvas: FrameLocator;
  page: Page;
  // The width the canvas really has, which the site page must be given to compare layouts.
  canvasWidth(): Promise<number>;
}

const session = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

async function saveDraft(page: Page, slug: string, tree: TreeNode[]): Promise<string> {
  const authorization = `Bearer ${await session()}`;
  // A second POST for the same slug fails; the draft is overwritten below either way.
  await page.request.post(`${STOREFRONT}/api/stores/${STORE}/pages`, { headers: { authorization }, data: { slug, title: slug } });
  const saved = await page.request.put(`${STOREFRONT}/api/stores/${STORE}/pages/${slug}`, {
    headers: { authorization },
    data: { data: { content: tree, root: { props: {} } }, source: 'editor' },
  });
  expect(saved.status(), await saved.text()).toBe(200);
  return authorization;
}

// Puck's canvas fills what the sidebars leave of the window until a device is picked.
const CHROME_WIDTH = 560;

/**
 * Saves `tree` as the draft of a scratch page and opens it in the real editor inside the Meta4 harness.
 * `width` asks for a canvas about that wide by sizing the window; read `canvasWidth()` for the real one.
 */
export async function openEditor(page: Page, slug: string, tree: TreeNode[], width?: number): Promise<EditorHandle> {
  await saveDraft(page, slug, tree);
  if (width) await page.setViewportSize({ width: width + CHROME_WIDTH, height: 1000 });
  await page.goto(`${HARNESS}/?src=${encodeURIComponent(`${STOREFRONT}/_editor/${STORE}/${slug}`)}`);
  await page.evaluate((t) => (window as unknown as { setToken(t: string): void }).setToken(t), await session());
  const ui = page.frameLocator('#editor');
  const canvas = ui.frameLocator('#preview-frame');
  await expect(canvas.locator('[data-puck-component]').first()).toBeVisible();
  return { ui, canvas, page, canvasWidth: () => canvas.locator('body').evaluate(() => innerWidth) };
}

/** The same draft as the public site renders it (the draft preview route), in its own page at `width` px. */
export async function openSite(page: Page, slug: string, tree: TreeNode[], width: number): Promise<Page> {
  const authorization = await saveDraft(page, slug, tree);
  const link = await page.request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization },
    data: { storeId: STORE, slug, scope: 'preview' },
  });
  expect(link.status()).toBe(200);
  const { url } = (await link.json()) as { url: string };
  const site = await page.context().newPage();
  await site.setViewportSize({ width, height: 900 });
  await site.goto(`${STOREFRONT}${url}`);
  return site;
}
