import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'forms-site.localhost:3100';
const token = (tenantId = 'tenant-a') => signToken({ sub: `user-${tenantId}`, tenantId, role: 'tenant' });

async function owner(request: APIRequestContext, path: string, tenantId?: string) {
  return request.get(`${ORIGIN}${path}`, { headers: { authorization: `Bearer ${await token(tenantId)}` } });
}

let storeId = '';

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, {
    headers: { authorization: `Bearer ${await token()}` },
    data: { name: 'Forms site', subdomain: 'forms-site', templateId: 'tpl-business' },
  });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
  const published = await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: { authorization: `Bearer ${await token()}` }, data: {} });
  expect(published.status()).toBe(200);
});

test('a visitor sends the contact form without leaving the page and the owner reads the message', async ({ page, request }) => {
  await page.goto(`http://${HOST}/contact`);
  const form = page.locator('form[action="/api/forms/contact-form"]');
  await form.locator('input[name="name"]').fill('Ann Visitor');
  await form.locator('input[name="email"]').fill('ann@example.com');
  await form.getByRole('checkbox').check();
  await form.getByRole('button').click();
  await expect(page.getByRole('status').filter({ hasText: 'Thank you! We will contact you soon.' }).last()).toBeVisible();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(form.locator('input[name="email"]')).toHaveValue('');

  const list = await (await owner(request, `/api/stores/${storeId}/forms`)).json();
  expect(list.total).toBe(1);
  expect(list.items[0]).toMatchObject({ status: 'NEW', formKey: 'contact-form', content: { name: 'Ann Visitor', email: 'ann@example.com', consent: true } });
  expect(JSON.stringify(list.items[0].metadata)).not.toMatch(/127\.0\.0\.1|::1/);
});

test('the same form works with scripts switched off and shows the thank-you message', async ({ browser, request }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`http://${HOST}/contact`);
  const form = page.locator('form[action="/api/forms/contact-form"]');
  await expect(page.locator('#contact-form-sent')).toBeHidden();
  await form.locator('input[name="name"]').fill('Bob NoScript');
  await form.locator('input[name="email"]').fill('bob@example.com');
  await expect(form.locator('input[name="consent"]')).toHaveCount(1);
  await form.getByRole('checkbox').check();
  await form.getByRole('button').click();
  await expect(page).toHaveURL(/\/contact#contact-form-sent$/);
  await expect(page.locator('#contact-form-sent')).toBeVisible();
  await context.close();

  const list = await (await owner(request, `/api/stores/${storeId}/forms?formKey=contact-form`)).json();
  expect(list.items.map((i: { content: { name: string } }) => i.content.name)).toContain('Bob NoScript');
});

test('the owner exports the messages as a file and another tenant is refused', async ({ request }) => {
  const csv = await owner(request, `/api/stores/${storeId}/forms/export?formKey=contact-form`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()['content-type']).toContain('text/csv');
  const text = await csv.text();
  expect(text).toContain('Ann Visitor');
  expect(text.split('\r\n')[0]).toContain('Received,Status,name,email,consent');
  for (const path of [`/api/stores/${storeId}/forms`, `/api/stores/${storeId}/forms/export?formKey=contact-form`]) {
    expect((await owner(request, path, 'tenant-b')).status()).toBe(403);
  }
  const anonymous = await request.get(`${ORIGIN}/api/stores/${storeId}/forms`);
  expect(anonymous.status()).toBe(401);
});

test('a post from another site is refused and a flood is slowed down', async ({ request }) => {
  const foreign = await request.post(`${ORIGIN}/api/forms/contact-form`, {
    headers: { host: HOST, origin: 'https://evil.test', 'content-type': 'application/json' },
    data: { values: { name: 'Mallory', email: 'm@example.com', consent: 'on' } },
  });
  expect(foreign.status()).toBe(403);
  const codes: number[] = [];
  for (let i = 0; i < 7; i++) {
    const res = await request.post(`${ORIGIN}/api/forms/contact-form`, {
      headers: { host: HOST, origin: `http://${HOST}`, 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
      data: { values: { name: `Flood ${i}`, email: 'f@example.com', consent: 'on' } },
    });
    codes.push(res.status());
  }
  expect(codes.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
  expect(codes.slice(5)).toEqual([429, 429]);
});
