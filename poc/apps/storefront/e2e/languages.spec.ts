import { expect, test } from '@playwright/test';

const STOREFRONT = 'http://localhost:3100';
const host = 'store-a.localhost:3100';
const get = (request: import('@playwright/test').APIRequestContext, path: string) =>
  request.get(`${STOREFRONT}${path}`, { headers: { host }, maxRedirects: 0 });

test('the prefix of the default language is redirected to the address without it, keeping the query', async ({ request }) => {
  const res = await get(request, '/uk/about?x=1');
  expect(res.status()).toBe(308);
  const location = new URL(res.headers().location!);
  expect(location.host).toBe(host);
  expect(location.pathname + location.search).toBe('/about?x=1');
  expect(new URL((await get(request, '/uk')).headers().location!).pathname).toBe('/');
});

test('an address cannot send the visitor to another host', async ({ request }) => {
  for (const path of ['/uk//evil.test', '/uk/%5Cevil.test', '/UK///evil.test']) {
    const res = await get(request, path);
    const location = res.headers().location ?? '';
    expect(location.startsWith('//'), path).toBe(false);
    expect(location, path).not.toContain('evil.test/evil');
    const where = new URL(location, STOREFRONT).host;
    // Next normalises a doubled slash before the proxy and answers with its own address, which has no site host.
    if (path.includes('//')) expect([host, new URL(STOREFRONT).host], path).toContain(where);
    else expect(where, path).toBe(host);
  }
});

test('the page says the language of the address, and a code the site lacks is an ordinary missing page', async ({ request }) => {
  const home = await (await get(request, '/')).text();
  expect(home).toContain('<html lang="uk">');
  const missing = await get(request, '/de/about');
  expect(missing.status()).toBe(404);
  expect((await get(request, '/en/about')).status()).toBe(404);
});
