import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'coffee-shop.localhost:3100';
const token = () => signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' });

async function api(request: APIRequestContext, method: 'get' | 'post' | 'patch', path: string, data?: unknown) {
  const res = await request[method](`${ORIGIN}${path}`, { headers: { authorization: `Bearer ${await token()}` }, data });
  return { status: res.status(), body: await res.json() };
}

test('a shopper buys a coffee from a catalog site and the tenant sees the order', async ({ page, request }) => {
  const job = await api(request, 'post', '/api/provision', {
    name: 'Coffee shop',
    subdomain: 'coffee-shop',
    templateId: 'tpl-fashion',
    catalogId: 'col-drinks',
  });
  expect(job.body.status).toBe('done');
  const storeId = job.body.storeId as string;
  expect((await api(request, 'post', `/api/stores/${storeId}/publish`, {})).status).toBe(200);

  await page.goto(`http://${HOST}/`);
  await expect(page.getByRole('heading', { name: 'Фільтр-кава Ефіопія 250 г' })).toBeVisible(); // uk-input: seed data
  await page.getByRole('link', { name: 'Фільтр-кава Ефіопія 250 г' }).click(); // uk-input: seed data
  await expect(page).toHaveURL(/\/products\/dr-1$/);
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('msf:recent'))).toBe('["dr-1"]');
  await page.getByLabel('Quantity').fill('3');
  await page.getByRole('button', { name: 'Add to cart' }).click();

  await page.goto(`http://${HOST}/cart`);
  await page.getByRole('link', { name: 'Оформити замовлення' }).click(); // uk-input
  await page.getByLabel('Ім\'я').fill('Ann'); // uk-input
  await page.getByLabel('Телефон').fill('+380 50 123 45 67'); // uk-input
  await page.getByRole('button', { name: 'Замовити' }).click(); // uk-input
  await expect(page).toHaveURL(/\/order\/[\w-]+$/);
  await expect(page.getByRole('heading', { name: 'Замовлення №1' })).toBeVisible(); // uk-input

  const orders = await api(request, 'get', `/api/stores/${storeId}/orders`);
  expect(orders.body.orders[0]).toMatchObject({ number: 1, customer: { name: 'Ann' } });
  expect(orders.body.orders[0].lines[0]).toMatchObject({ productId: 'dr-1', quantity: 3 });
});

test('a site without a catalog has no cart page', async ({ request }) => {
  const job = await api(request, 'post', '/api/provision', { name: 'Plain', subdomain: 'plain-site', templateId: 'tpl-business' });
  expect(job.body.status).toBe('done');
  await api(request, 'patch', `/api/stores/${job.body.storeId}`, { shopEnabled: false });
  expect((await api(request, 'post', `/api/stores/${job.body.storeId}/publish`, {})).status).toBe(200);
  const res = await request.get(`${ORIGIN}/cart`, { headers: { host: 'plain-site.localhost:3100' }, maxRedirects: 0 });
  expect(res.status()).toBe(404);
  expect(res.headers()['cache-control']).toBe('no-store');
});
