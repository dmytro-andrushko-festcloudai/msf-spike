import { expect, test } from '@playwright/test';

const STOREFRONT = 'http://localhost:3100';
const host = 'store-a.localhost:3100';
const get = (request: import('@playwright/test').APIRequestContext, path: string) =>
  request.get(`${STOREFRONT}${path}`, { headers: { host }, maxRedirects: 0 });

test('a missing address and the address 404 itself both answer 404', async ({ request }) => {
  for (const path of ['/no-such-page', '/404']) expect((await get(request, path)).status(), path).toBe(404);
});

test('the 404 page is not in the sitemap', async ({ request }) => {
  const res = await get(request, '/sitemap.xml');
  expect(await res.text()).not.toMatch(/\/404</);
});

const shot = (name: string) => (process.env.NOT_FOUND_SHOT ? `${process.env.NOT_FOUND_SHOT}-${name}.png` : `not-found-${name}.png`);

for (const [name, siteHost, shop] of [['shop', host, true], ['no-shop', 'site-b4.localhost:3100', false]] as const) {
  test(`a missing address shows the page of the ${name} site, with its theme, header, a way home and ${shop ? 'products' : 'nothing else'}`, async ({ browser }) => {
    for (const [label, width] of [['desktop', 1280], ['mobile', 390]] as const) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const res = await page.goto(`http://${siteHost}/no-such-page`);
      expect(res?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Цю сторінку не знайдено'); // uk-input
      await expect(page.locator('#not-found-home')).toBeVisible();
      await expect(page.locator('#not-found-home')).toHaveAttribute('href', '/');
      await expect(page.locator('#site-header')).toBeVisible();
      await expect(page.locator('main.theme-root')).toBeVisible();
      await expect(page.locator('#not-found-catalog')).toHaveCount(shop ? 1 : 0);
      await expect(page.locator('#not-found-products')).toHaveCount(shop ? 1 : 0);
      if (shop) await expect(page.locator('#not-found-catalog')).toHaveAttribute('href', '/products');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: shot(`${name}-${label}`), fullPage: true });
      await page.close();
    }
  });
}
