import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'checkout-shop.localhost:3100';
const SHOTS = process.env.CHECKOUT_SHOTS;
const token = () => signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' });

let provisioned = false;

async function provision(request: APIRequestContext) {
  if (provisioned) return;
  provisioned = true;
  const res = await request.post(`${ORIGIN}/api/provision`, {
    headers: { authorization: `Bearer ${await token()}` },
    data: { name: 'Checkout shop', subdomain: 'checkout-shop', templateId: 'tpl-fashion', catalogId: 'col-drinks' },
  });
  const job = await res.json();
  expect(job.status).toBe('done');
  const published = await request.post(`${ORIGIN}/api/stores/${job.storeId}/publish`, { headers: { authorization: `Bearer ${await token()}` }, data: {} });
  expect(published.status()).toBe(200);
}

async function addToCart(page: Page, productId: string, quantity: number) {
  await page.goto(`http://${HOST}/products/${productId}`);
  await page.getByLabel('Quantity').fill(String(quantity));
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect.poll(() => page.evaluate((id) => window.localStorage.getItem('msf.cart')?.includes(id), productId)).toBe(true);
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function checkoutFlow(page: Page, request: APIRequestContext, shot: string) {
  await provision(request);
  await addToCart(page, 'dr-1', 2);
  await addToCart(page, 'dr-2', 1);
  await page.goto(`http://${HOST}/checkout`);
  await expect(page.getByRole('heading', { level: 1, name: 'Моє замовлення' })).toBeVisible(); // uk-input
  await expect(page.getByRole('group', { name: '1. Ваші дані' })).toBeVisible(); // uk-input
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Кошик' })).toHaveAttribute('href', '/cart'); // uk-input
  await expect(page.getByTestId('checkout-summary')).toContainText('3 шт.'); // uk-input
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}-${shot}-form.png`, fullPage: true });

  await page.getByLabel('Ім\'я').fill('Ann'); // uk-input
  await page.getByLabel('Телефон').fill('+380 50 123 45 67'); // uk-input
  await page.getByRole('button', { name: 'Замовити' }).click(); // uk-input
  await expect(page).toHaveURL(/\/order\/[\w-]+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Дякуємо за замовлення!' })).toBeVisible(); // uk-input
  await expect(page.getByRole('heading', { name: /Замовлення №\d+/ })).toBeVisible(); // uk-input
  await expect(page.getByRole('link', { name: 'На головну' })).toHaveAttribute('href', '/'); // uk-input
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}-${shot}-order.png`, fullPage: true });
}

test('a shopper fills the checkout form, places the order and sees the confirmation', async ({ page, request }) => {
  await checkoutFlow(page, request, '1280');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the checkout page and the confirmation do not scroll sideways', async ({ page, request }) => {
    await checkoutFlow(page, request, '390');
  });
});
