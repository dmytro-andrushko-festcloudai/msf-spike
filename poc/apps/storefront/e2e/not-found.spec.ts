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

test('a missing address shows the page of the site, with its theme, header and a way home', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const res = await page.goto(`http://${host}/no-such-page`);
  expect(res?.status()).toBe(404);
  await expect(page.locator('#not-found-home')).toBeVisible();
  await expect(page.locator('#not-found-home')).toHaveAttribute('href', '/');
  await expect(page.locator('#site-header')).toBeVisible();
  await expect(page.locator('main.theme-root')).toBeVisible();
  await page.screenshot({ path: process.env.NOT_FOUND_SHOT ?? 'not-found.png' });
  await page.close();
});
