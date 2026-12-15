import { expect, test, type APIRequestContext } from '@playwright/test';
import { EMBED_FRAME_SOURCES } from '@msf/block-schema';
import { signToken } from '../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const HOST = 'store-a.localhost:3100';

const a = async () => ({ authorization: `Bearer ${await signToken({ sub: 'u-a', tenantId: 'tenant-a', role: 'tenant' })}` });
const b = async () => ({ authorization: `Bearer ${await signToken({ sub: 'u-b', tenantId: 'tenant-b', role: 'tenant' })}` });

const png = (w: number, h: number) =>
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, w >> 24, w >> 16, w >> 8, w, h >> 24, h >> 16, h >> 8, h, 8, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78, 68, 0xae, 0x42, 0x60, 0x82]);

async function upload(request: APIRequestContext, file: Buffer) {
  const created = await request.post(`${STOREFRONT}/api/stores/store-a/media`, {
    headers: await a(),
    data: { filename: 'photo.png', mimeType: 'image/png', sizeBytes: file.length },
  });
  expect(created.status()).toBe(201);
  const ticket = (await created.json()) as { assetId: string; uploadUrl: string };
  const put = await request.put(new URL(ticket.uploadUrl, STOREFRONT).toString(), { headers: { 'content-type': 'image/png' }, data: file });
  expect(put.status()).toBe(204);
  const done = await request.post(`${STOREFRONT}/api/stores/store-a/media/${ticket.assetId}/complete`, { headers: await a() });
  expect(done.status()).toBe(200);
  return ((await done.json()) as { asset: { id: string; url: string; width: number; height: number } }).asset;
}

test('an uploaded image is shown by an Image with its size, and served with long caching and no scripting', async ({ request }) => {
  const asset = await upload(request, png(640, 480));
  expect(asset.url).toMatch(/^\/media\/tenant-a\/websites\/store-a\/.+\.png$/);

  const pageUrl = `${STOREFRONT}/api/stores/store-a/pages/home`;
  const draft = (await (await request.get(pageUrl, { headers: await a() })).json()) as { data: { content: unknown[]; root: unknown } };
  const image = { type: 'Image', props: { id: 'e2e-media-image', src: asset.url, mediaId: asset.id, alt: 'Uploaded in the e2e run' } };
  const saved = await request.put(pageUrl, { headers: await a(), data: { data: { content: [...draft.data.content, image], root: draft.data.root }, source: 'editor' } });
  expect(saved.status()).toBe(200);
  expect((await request.post(`${STOREFRONT}/api/stores/store-a/publish`, { headers: await a() })).status()).toBe(200);

  const html = await (await request.get(`${STOREFRONT}/`, { headers: { host: HOST } })).text();
  const tag = html.match(/<img[^>]*id="e2e-media-image"[^>]*>/)?.[0] ?? '';
  expect(tag).toContain(`src="${asset.url}"`);
  expect(tag).toContain('width="640"');
  expect(tag).toContain('height="480"');
  expect(tag).toContain('alt="Uploaded in the e2e run"');

  const file = await request.get(`${STOREFRONT}${asset.url}`);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toBe('image/png');
  expect(file.headers()['cache-control']).toContain('immutable');
  expect(file.headers()['x-content-type-options']).toBe('nosniff');
  expect(file.headers()['content-security-policy']).toBe("sandbox; default-src 'none'; frame-ancestors 'none'");
});

test('a page cannot carry an image from outside the library', async ({ request }) => {
  const pageUrl = `${STOREFRONT}/api/stores/store-a/pages/home`;
  const draft = (await (await request.get(pageUrl, { headers: await a() })).json()) as { data: { content: unknown[]; root: unknown } };
  const evil = { type: 'Image', props: { id: 'e2e-evil', src: 'https://evil.example/a.png', alt: 'x' } };
  const res = await request.put(pageUrl, { headers: await a(), data: { data: { content: [...draft.data.content, evil], root: draft.data.root }, source: 'editor' } });
  expect(res.status()).toBe(400);
  expect(JSON.stringify(await res.json())).toContain('Choose an image from the media library');
});

test("a page cannot show another tenant's picture", async ({ request }) => {
  const pageUrl = `${STOREFRONT}/api/stores/store-a/pages/home`;
  const draft = (await (await request.get(pageUrl, { headers: await a() })).json()) as { data: { content: unknown[]; root: unknown } };
  const theirs = { type: 'Image', props: { id: 'e2e-theirs', src: '/media/tenant-b/library/a1.png', alt: 'x' } };
  const res = await request.put(pageUrl, { headers: await a(), data: { data: { content: [...draft.data.content, theirs], root: draft.data.root }, source: 'editor' } });
  expect(res.status()).toBe(400);
});

test("another tenant gets nothing of this site's library", async ({ request }) => {
  const asset = await upload(request, png(10, 10));
  expect((await request.get(`${STOREFRONT}/api/stores/store-a/media`, { headers: await b() })).status()).toBe(403);
  expect((await request.delete(`${STOREFRONT}/api/stores/store-a/media/${asset.id}`, { headers: await b() })).status()).toBe(403);
  expect((await request.get(`${STOREFRONT}/api/stores/store-a/media`)).status()).toBe(401);
});

test('a file that is not an image is refused by its content, not by its name', async ({ request }) => {
  const text = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const created = await request.post(`${STOREFRONT}/api/stores/store-a/media`, {
    headers: await a(),
    data: { filename: 'cat.png', mimeType: 'image/png', sizeBytes: text.length },
  });
  const ticket = (await created.json()) as { assetId: string; uploadUrl: string };
  await request.put(new URL(ticket.uploadUrl, STOREFRONT).toString(), { headers: { 'content-type': 'image/png' }, data: text });
  const done = await request.post(`${STOREFRONT}/api/stores/store-a/media/${ticket.assetId}/complete`, { headers: await a() });
  expect(done.status()).toBe(422);
});

test('every page of the site allows only the listed embed hosts in frames', async ({ request }) => {
  const res = await request.get(`${STOREFRONT}/`, { headers: { host: HOST } });
  const csp = res.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("frame-ancestors 'none'");
  const frames = /frame-src ([^;]*)/.exec(csp)?.[1]?.split(' ') ?? [];
  expect(frames.sort()).toEqual([...EMBED_FRAME_SOURCES].sort());
});
