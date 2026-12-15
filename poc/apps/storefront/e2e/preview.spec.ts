import { expect, test, type APIRequestContext } from '@playwright/test';
import { EMBED_FRAME_SOURCES } from '@msf/block-schema';
import { createMockData } from '@msf/data';
import { signPreviewToken, signToken } from '../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const HARNESS = 'http://127.0.0.1:3101';

const session = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

async function previewUrl(request: APIRequestContext, storeId = 'store-a', slug = 'home'): Promise<string> {
  const res = await request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization: `Bearer ${await session()}` },
    data: { storeId, slug, scope: 'preview' },
  });
  expect(res.status()).toBe(200);
  const { url } = (await res.json()) as { url: string };
  expect(url.startsWith('/_preview/')).toBe(true);
  return url;
}

const main = (html: string) => /<main\b[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1];

async function heroTitle(storeId: string, tenantId: string): Promise<string> {
  const data = createMockData({ statePath: process.env.DATA_STATE_PATH });
  const draft = await data.pages.getDraft(tenantId, storeId, 'home', 'uk');
  const hero = draft.data.content.find((c) => c.type === 'HeroSection')!;
  return String((hero.props.children as { props: { text: string } }[])[0]!.props.text);
}

test('/_preview without pt returns 403', async ({ request }) => {
  const res = await request.get(`${STOREFRONT}/_preview/store-a/home`);
  expect(res.status()).toBe(403);
  expect(await res.text()).toBe('Forbidden');
});

test('/_preview with a token of another store returns 403 and none of its content', async ({ request }) => {
  const url = await previewUrl(request, 'store-a', 'home');
  const res = await request.get(`${STOREFRONT}${url.replace('/_preview/store-a/', '/_preview/store-b1/')}`);
  expect(res.status()).toBe(403);
  expect(await res.text()).not.toContain(await heroTitle('store-b1', 'tenant-b'));
});

test('/_preview with an expired token returns 403', async ({ request }) => {
  const pt = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' }, -10);
  expect((await request.get(`${STOREFRONT}/_preview/store-a/home?pt=${pt}`)).status()).toBe(403);
});

test('/_preview renders the draft, not the published page', async ({ request }) => {
  const res = await request.get(`${STOREFRONT}${await previewUrl(request)}`);
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain(await heroTitle('store-a', 'tenant-a'));
});

test('after publish, preview HTML of the page equals the public page HTML', async ({ request }) => {
  const published = await request.post(`${STOREFRONT}/api/stores/store-a/publish`, {
    headers: { authorization: `Bearer ${await session()}` },
  });
  expect(published.ok()).toBe(true);

  const preview = await (await request.get(`${STOREFRONT}${await previewUrl(request)}`)).text();
  const pub = await (await request.get(`${STOREFRONT}/`, { headers: { host: 'store-a.localhost:3100' } })).text();
  expect(main(preview)).toContain(await heroTitle('store-a', 'tenant-a'));
  // A preview has no product pages or cart, so its grid shows no links or buy buttons; everything else is the same.
  const withoutLinks = (html: string) => (main(html) ?? '').replace(/<a\b[^>]*>|<\/a>|<button\b[^>]*>.*?<\/button>/g, '');
  expect(withoutLinks(preview)).toBe(withoutLinks(pub));
});

test("response of /_preview has frame-ancestors with the Meta4 origin, response of the public page has 'none'", async ({
  request,
}) => {
  const preview = await request.get(`${STOREFRONT}${await previewUrl(request)}`);
  expect(preview.headers()['content-security-policy']).toBe(`frame-ancestors ${HARNESS}; frame-src ${EMBED_FRAME_SOURCES.join(' ')}`);
  expect(preview.headers()['referrer-policy']).toBe('no-referrer');
  expect(preview.headers()['x-content-type-options']).toBe('nosniff');
  expect(preview.headers()['x-robots-tag']).toBe('noindex');
  expect(preview.headers()['cache-control']).toContain('no-store');
  expect(await preview.text()).toMatch(/<meta name="robots" content="noindex, nofollow"/);

  const others = [
    request.get(`${STOREFRONT}/`, { headers: { host: 'store-a.localhost:3100' } }),
    request.get(`${STOREFRONT}/sitemap.xml`, { headers: { host: 'store-a.localhost:3100' } }),
    request.get(`${STOREFRONT}/nope`, { headers: { host: 'store-a.localhost:3100' } }),
    request.get(`${STOREFRONT}/`, { headers: { host: 'nope.localhost:3100' } }),
    request.get(`${STOREFRONT}/api/stores`),
  ];
  for (const res of await Promise.all(others)) {
    expect(res.headers()['content-security-policy'], res.url()).toBe(`frame-ancestors 'none'; frame-src ${EMBED_FRAME_SOURCES.join(' ')}`);
    expect(res.headers()['referrer-policy'], res.url()).toBe('no-referrer');
  }
});

test('Meta4 can embed the preview in an iframe', async ({ page, request }) => {
  await page.goto(`${HARNESS}/?src=${encodeURIComponent(STOREFRONT + (await previewUrl(request)))}`);
  await expect(page.frameLocator('#frame').locator('main h1').first()).toHaveText(
    await heroTitle('store-a', 'tenant-a'),
  );
});
