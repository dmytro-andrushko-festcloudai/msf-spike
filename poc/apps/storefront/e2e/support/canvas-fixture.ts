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
  canvasHeight(): Promise<number>;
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

const DEVICE_AT_MOST = [
  [640, 'mobile', 390],
  [1024, 'tablet', 768],
] as const;

/**
 * Saves `tree` as the draft of a scratch page and opens it in the real editor inside the Meta4 harness.
 * `width` picks the device switch button whose canvas is the smallest that is at least that wide
 * (390, 768 or 1280); read `canvasWidth()` for the real width.
 */
export async function openEditor(page: Page, slug: string, tree: TreeNode[], width?: number): Promise<EditorHandle> {
  await saveDraft(page, slug, tree);
  await page.goto(`${HARNESS}/?src=${encodeURIComponent(`${STOREFRONT}/_editor/${STORE}/${slug}`)}`);
  await page.evaluate((t) => (window as unknown as { setToken(t: string): void }).setToken(t), await session());
  const ui = page.frameLocator('#editor');
  const canvas = ui.frameLocator('#preview-frame');
  await expect(canvas.locator(tree.length > 0 ? '[data-puck-component]' : '[data-puck-dropzone]').first()).toBeVisible();
  const canvasWidth = () => canvas.locator('body').evaluate(() => innerWidth);
  if (width) {
    const [, device, wide] = DEVICE_AT_MOST.find(([max]) => width <= max) ?? [0, 'desktop', 1280];
    await ui.getByTestId(`device:${device}`).click();
    await expect.poll(canvasWidth).toBe(wide);
  }
  const canvasHeight = () => canvas.locator('body').evaluate(() => innerHeight);
  return { ui, canvas, page, canvasWidth, canvasHeight };
}

/** The same draft as the public site renders it (the draft preview route), in its own page at `width` x `height` px. */
export async function openSite(page: Page, slug: string, tree: TreeNode[], width: number, height = 900): Promise<Page> {
  const authorization = await saveDraft(page, slug, tree);
  const link = await page.request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization },
    data: { storeId: STORE, slug, scope: 'preview' },
  });
  expect(link.status()).toBe(200);
  const { url } = (await link.json()) as { url: string };
  const site = await page.context().newPage();
  await site.setViewportSize({ width, height });
  await site.goto(`${STOREFRONT}${url}`);
  return site;
}
