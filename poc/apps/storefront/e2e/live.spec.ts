import { expect, test, type APIRequestContext } from '@playwright/test';
import { createMockData } from '@poc/data';
import { signPreviewToken, signToken } from '../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const HARNESS = 'http://127.0.0.1:3101';

const session = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

async function link(request: APIRequestContext, scope: 'live' | 'preview', storeId = 'store-a', slug = 'home') {
  const res = await request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization: `Bearer ${await session()}` },
    data: { storeId, slug, scope },
  });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { url: string }).url;
}

const main = (html: string) => /<main\b[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1];

async function publishedBanner(): Promise<string> {
  const data = createMockData({ statePath: process.env.DATA_STATE_PATH });
  const page = await data.pages.getPublished('store-a', 'home', 'uk');
  return String(page!.data.content.find((c) => c.type === 'Banner')!.props.title);
}

test('/_live without a token or with another scope, store, slug or an expired token returns a bare 403', async ({ request }) => {
  const live = await link(request, 'live');
  const preview = await link(request, 'preview');
  const expired = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'live' }, -10);
  const urls = [
    `${STOREFRONT}/_live/store-a/home`,
    `${STOREFRONT}${live.replace('/store-a/', '/store-b1/')}`,
    `${STOREFRONT}${live.replace('/home?', '/about?')}`,
    `${STOREFRONT}/_live/store-a/home?pt=${new URL(preview, STOREFRONT).searchParams.get('pt')}`,
    `${STOREFRONT}/_live/store-a/home?pt=${expired}`,
  ];
  for (const url of urls) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(403);
    expect(await res.text(), url).toBe('Forbidden');
  }
  expect((await request.get(`${STOREFRONT}${preview.replace('_preview', '_live')}`)).status()).toBe(403);
  expect((await request.get(`${STOREFRONT}${live.replace('_live', '_preview')}`)).status()).toBe(403);
});

test('/_live renders the published page like the public site and is framed by Meta4 only', async ({ request }) => {
  const published = await request.post(`${STOREFRONT}/api/stores/store-a/publish`, {
    headers: { authorization: `Bearer ${await session()}` },
  });
  expect(published.ok()).toBe(true);

  const res = await request.get(`${STOREFRONT}${await link(request, 'live')}`);
  expect(res.status()).toBe(200);
  const framed = await res.text();
  const pub = await (await request.get(`${STOREFRONT}/`, { headers: { host: 'store-a.localhost:3100' } })).text();
  expect(main(framed)).toContain(await publishedBanner());
  expect(main(framed)).toBe(main(pub));
  expect(framed).toMatch(/<meta name="robots" content="noindex, nofollow"/);

  const h = res.headers();
  expect(h['content-security-policy']).toBe(`frame-ancestors ${HARNESS}`);
  expect(h['x-robots-tag']).toBe('noindex');
  expect(h['cache-control']).toContain('no-store');
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['x-content-type-options']).toBe('nosniff');

  const site = await request.get(`${STOREFRONT}/`, { headers: { host: 'store-a.localhost:3100' } });
  expect(site.headers()['content-security-policy']).toBe("frame-ancestors 'none'");
});

test('/_live of a slug without a published version is a not-found page', async ({ request }) => {
  const res = await request.get(`${STOREFRONT}${await link(request, 'live', 'store-a', 'no-such-page')}`);
  expect(res.status()).toBe(404);
});

test('Meta4 can embed the published version in an iframe', async ({ page, request }) => {
  await page.goto(`${HARNESS}/?src=${encodeURIComponent(STOREFRONT + (await link(request, 'live')))}`);
  await expect(page.frameLocator('#editor').locator('main h1').first()).toHaveText(await publishedBanner());
});
