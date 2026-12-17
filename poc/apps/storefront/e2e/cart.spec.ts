import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'cart-shop.localhost:3100';
const SHOTS = process.env.CART_SHOTS;
const token = () => signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' });

let provisioned = false;

async function provision(request: APIRequestContext) {
  if (provisioned) return;
  provisioned = true;
  const res = await request.post(`${ORIGIN}/api/provision`, {
    headers: { authorization: `Bearer ${await token()}` },
    data: { name: 'Cart shop', subdomain: 'cart-shop', templateId: 'tpl-fashion', catalogId: 'col-drinks' },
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

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the cart page does not scroll sideways and keeps the summary below the list', async ({ page, request }) => {
    await provision(request);
    await addToCart(page, 'dr-1', 2);
    await addToCart(page, 'dr-2', 1);
    await page.goto(`http://${HOST}/cart`);
    const item = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Прибрати / }) }).first(); // uk-input
    await expect(item).toBeVisible();
    const summary = page.getByTestId('cart-summary');
    expect((await summary.boundingBox())!.y).toBeGreaterThan((await item.boundingBox())!.y);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS.replace('1280', '390')}-two-items.png`, fullPage: true });
    const remove = page.getByRole('button', { name: /^Прибрати / }); // uk-input
    await remove.first().click();
    await remove.first().click();
    await expect(page.getByText('Ваш кошик порожній')).toBeVisible(); // uk-input
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS.replace('1280', '390')}-empty.png`, fullPage: true });
  });
});

test('the cart page lists the items, changes quantities, removes items and shows an empty state', async ({ page, request }) => {
  await provision(request);
  await addToCart(page, 'dr-1', 2);
  await addToCart(page, 'dr-2', 1);

  await page.goto(`http://${HOST}/cart`);
  await expect(page.getByRole('heading', { level: 1, name: 'Мій кошик' })).toBeVisible(); // uk-input
  const items = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Прибрати / }) }); // uk-input
  await expect(items).toHaveCount(2);
  const first = items.first();
  await expect(first.getByRole('spinbutton')).toHaveValue('2');
  await expect(first.getByRole('button', { name: 'Збільшити кількість' })).toBeVisible(); // uk-input
  const summary = page.getByTestId('cart-summary');
  await expect(summary).toContainText('3 шт.'); // uk-input
  await expect(page.getByRole('link', { name: 'Продовжити покупки' })).toHaveAttribute('href', '/products'); // uk-input
  await expect(page.getByRole('link', { name: 'Оформити замовлення' })).toHaveAttribute('href', '/checkout'); // uk-input
  if (SHOTS) await page.screenshot({ path: `${SHOTS}-two-items.png`, fullPage: true });
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  await first.getByRole('button', { name: 'Збільшити кількість' }).click(); // uk-input
  await expect(first.getByRole('spinbutton')).toHaveValue('3');
  await expect(summary).toContainText('4 шт.'); // uk-input
  await expect.poll(() => page.evaluate(() => JSON.parse(window.localStorage.getItem('msf.cart') ?? '[]')[0].quantity)).toBe(3);

  await items.last().getByRole('button', { name: /^Прибрати / }).click(); // uk-input
  await expect(items).toHaveCount(1);
  await first.getByRole('button', { name: /^Прибрати / }).click(); // uk-input
  await expect(page.getByText('Ваш кошик порожній')).toBeVisible(); // uk-input
  await expect(summary).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}-empty.png`, fullPage: true });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});
