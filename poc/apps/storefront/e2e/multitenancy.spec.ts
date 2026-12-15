import { expect, test, type APIRequestContext } from '@playwright/test';
import { createMockData } from '@msf/data';

const get = (request: APIRequestContext, host: string, path = '/') =>
  request.get(`http://localhost:3100${path}`, { headers: { host }, maxRedirects: 0 });

test.beforeAll(async () => {
  const data = createMockData({ statePath: process.env.DATA_STATE_PATH });
  for (const host of ['store-a.localhost', 'store-b1.localhost']) {
    const site = await data.domains.resolve(host);
    if (!site) throw new Error(`seed missing ${host}`);
    await data.publish.create(site.tenantId, site.storeId);
  }
});

test('store-a and store-b1 show different home titles', async ({ request }) => {
  const a = await (await get(request, 'store-a.localhost:3100')).text();
  const b = await (await get(request, 'store-b1.localhost:3100')).text();
  expect(a).toContain('<title>');
  const title = (h: string) => /<title>([^<]*)<\/title>/.exec(h)?.[1];
  expect(title(a)).not.toBe(title(b));
  expect(a).not.toBe(b);
});

test('nope.localhost returns 404', async ({ request }) => {
  expect((await get(request, 'nope.localhost:3100')).status()).toBe(404);
});

test('host variants resolve identically or 404', async ({ request }) => {
  const base = await (await get(request, 'store-a.localhost:3100')).text();
  for (const host of ['STORE-A.localhost:3100', 'store-a.localhost.:3100', 'store-a.localhost']) {
    const res = await get(request, host);
    expect(res.status(), host).toBe(200);
    expect(await res.text(), host).toBe(base);
  }
  expect((await get(request, 'localhost:3100')).status()).toBe(404);
});

test('unknown page returns 404', async ({ request }) => {
  expect((await get(request, 'store-a.localhost:3100', '/nope')).status()).toBe(404);
});

test('/sites/store-a.localhost/ requested directly is 404', async ({ request }) => {
  expect((await get(request, 'store-a.localhost:3100', '/sites/store-a.localhost')).status()).toBe(404);
  expect((await get(request, 'store-a.localhost:3100', '/sites/store-b1.localhost')).status()).toBe(404);
});

test('store-a sitemap lists only store-a pages', async ({ request }) => {
  const xml = await (await get(request, 'store-a.localhost:3100', '/sitemap.xml')).text();
  expect(xml).toContain('http://store-a.localhost:3100/');
  expect(xml).not.toContain('store-b1');
  const robots = await (await get(request, 'store-a.localhost:3100', '/robots.txt')).text();
  expect(robots).toContain('Sitemap: http://store-a.localhost:3100/sitemap.xml');
});

test('HTML of home contains the hero title without running JS', async ({ request }) => {
  const html = await (await get(request, 'store-a.localhost:3100')).text();
  const data = createMockData({ statePath: process.env.DATA_STATE_PATH });
  const site = (await data.domains.resolve('store-a.localhost'))!;
  const home = (await data.pages.getPublished(site.storeId, 'home', 'uk'))!;
  const hero = home.data.content.find((c) => c.type === 'HeroSection')!;
  expect(html).toContain(String((hero.props.children as { props: { text: string } }[])[0]!.props.text));
});

test('/sites/ with a trailing slash is not served either', async ({ request }) => {
  const res = await request.get('http://localhost:3100/sites/store-a.localhost/', { headers: { host: 'store-a.localhost:3100' } });
  expect(res.status()).toBe(404);
});
