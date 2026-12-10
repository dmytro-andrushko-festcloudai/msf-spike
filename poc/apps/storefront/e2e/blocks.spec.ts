import { expect, test, type APIRequestContext } from '@playwright/test';
import { BLOCK_TYPES, blockDefinitions } from '@msf/block-schema';
import { signPreviewToken, signToken } from '../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const HARNESS = 'http://127.0.0.1:3101';

const platform = () => signToken({ sub: 'ops', tenantId: 'platform', role: 'platform' });
const tenant = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

async function blocksToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization: `Bearer ${await platform()}` },
    data: { scope: 'blocks' },
  });
  expect(res.status()).toBe(200);
  const { url } = (await res.json()) as { url: string };
  const pt = new URL(url, STOREFRONT).searchParams.get('pt');
  expect(pt).toBeTruthy();
  return pt!;
}

test('GET /api/blocks lists 7 blocks each with a previewUrl that returns 200 image/png', async ({ request }) => {
  const res = await request.get(`${STOREFRONT}/api/blocks`);
  expect(res.status()).toBe(200);
  const blocks = (await res.json()) as { type: string; label: string; previewUrl: string }[];
  expect(blocks.map((b) => b.type)).toEqual([...BLOCK_TYPES]);
  expect(blocks).toHaveLength(7);
  for (const b of blocks) {
    expect(b.previewUrl).toBe(`/block-previews/${b.type}.png`);
    const img = await request.get(`${STOREFRONT}${b.previewUrl}`);
    expect(img.status(), b.type).toBe(200);
    expect(img.headers()['content-type'], b.type).toBe('image/png');
  }
});

test('/_blocks/Banner without pt is 403', async ({ request }) => {
  for (const path of ['/_blocks/Banner', '/_blocks']) {
    const res = await request.get(`${STOREFRONT}${path}`);
    expect(res.status(), path).toBe(403);
    expect(await res.text(), path).toBe('Forbidden');
  }
});

test('/_blocks/Banner?variant=0 with a platform preview token renders the banner example', async ({ request }) => {
  const pt = await blocksToken(request);
  const res = await request.get(`${STOREFRONT}/_blocks/Banner?variant=0&theme=store-a&pt=${pt}`);
  expect(res.status()).toBe(200);
  const html = await res.text();
  const example = blockDefinitions.Banner.examples[0] as { title: string };
  expect(html).toContain(example.title);
  expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  expect(res.headers()['cache-control']).toContain('no-store');
  expect(res.headers()['content-security-policy']).toBe(`frame-ancestors ${HARNESS}`);

  const index = await request.get(`${STOREFRONT}/_blocks?pt=${pt}`);
  expect(index.status()).toBe(200);
  for (const type of BLOCK_TYPES) expect(await index.text()).toContain(`/_blocks/${type}?`);
});

test('a tenant session cannot get a blocks token', async ({ request }) => {
  const res = await request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization: `Bearer ${await tenant()}` },
    data: { scope: 'blocks' },
  });
  expect(res.status()).toBe(403);
});

test('a preview-scope token does not open /_blocks', async ({ request }) => {
  const pt = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
  expect((await request.get(`${STOREFRONT}/_blocks/Banner?pt=${pt}`)).status()).toBe(403);
  expect((await request.get(`${STOREFRONT}/_blocks?pt=${pt}`)).status()).toBe(403);
});

test('bad type or variant is a 404, never a crash', async ({ request }) => {
  const pt = await blocksToken(request);
  const paths = [
    '/_blocks/Banner?variant=999',
    '/_blocks/Banner?variant=-1',
    '/_blocks/Banner?variant=1.5',
    '/_blocks/Banner?variant=abc',
    '/_blocks/__proto__',
    '/_blocks/constructor',
    '/_blocks/toString',
    '/_blocks/nope',
  ];
  for (const path of paths) {
    const res = await request.get(`${STOREFRONT}${path}${path.includes('?') ? '&' : '?'}pt=${pt}`);
    expect(res.status(), path).toBe(404);
  }
  for (const theme of ['nope', '__proto__', 'constructor', 'toString']) {
    const res = await request.get(`${STOREFRONT}/_blocks/Banner?theme=${theme}&pt=${pt}`);
    expect(res.status(), theme).toBe(200);
    expect(await res.text(), theme).not.toContain('--color-primary');
  }
});

test("each block's editor drawer card shows its preview image", async ({ page }) => {
  await page.goto(`${HARNESS}/?src=${encodeURIComponent(`${STOREFRONT}/_editor/store-a/home`)}`);
  await page.evaluate((t) => (window as unknown as { setToken(t: string): void }).setToken(t), await tenant());
  const editor = page.frameLocator('#editor');
  // Puck also renders a non-interactive copy of each item behind it; only the draggable one carries the testid.
  const imgs = editor.locator('[data-testid^="drawer-item:"] img[src^="/block-previews/"]');
  await expect(imgs).toHaveCount(7);
  for (const type of BLOCK_TYPES) {
    await expect(editor.locator(`[data-testid="drawer-item:${type}"] img[src="/block-previews/${type}.png"]`)).toHaveCount(1);
  }
  await expect
    .poll(() => imgs.evaluateAll((els) => els.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0)))
    .toBe(true);
});
