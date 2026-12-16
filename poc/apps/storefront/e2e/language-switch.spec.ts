import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'lang-switch.localhost:3100';
const SITE = `http://${HOST}`;
const token = (tenantId = 'tenant-a') => signToken({ sub: `user-${tenantId}`, tenantId, role: 'tenant' });

const auth = async (tenantId?: string) => ({ authorization: `Bearer ${await token(tenantId)}` });

let storeId = '';

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, {
    headers: await auth(),
    data: { name: 'Language site', subdomain: 'lang-switch', templateId: 'tpl-business' },
  });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
});

test('the owner adds a language with a copy, and nothing shows until it is published', async ({ request }) => {
  const added = await request.post(`${ORIGIN}/api/stores/${storeId}/locales`, { headers: await auth(), data: { locale: 'en', copyFrom: true } });
  expect(added.status()).toBe(201);
  const body = await added.json();
  expect(body.locales.map((l: { locale: string }) => l.locale)).toEqual(['uk', 'en']);
  expect(body.suggestion).toBeNull();

  expect((await request.get(`${SITE}/en/contact`, { maxRedirects: 0 })).status()).toBe(404);

  const stranger = await request.post(`${ORIGIN}/api/stores/${storeId}/locales`, { headers: await auth('tenant-b'), data: { locale: 'pl' } });
  expect(stranger.status()).toBe(403);
});

test('the visitor opens the new language, switches back and forth, and the form on it leads to its own page', async ({ page, browser, request }) => {
  const published = await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} });
  expect(published.status()).toBe(200);

  await page.goto(`${SITE}/contact`);
  const menu = (name: string) => page.getByRole('button', { name: new RegExp(`: ${name}$`) });
  const choose = async (name: string) => {
    await page.locator('[data-site-header] [data-language-trigger]:visible').first().click();
    await page.locator('[data-language-list]').getByRole('link', { name }).click();
  };
  await expect(menu('Українська').first()).toBeVisible(); // uk-input
  await choose('English');
  await expect(page).toHaveURL(`${SITE}/en/contact`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(menu('English').first()).toBeVisible();
  await choose('Українська'); // uk-input
  await expect(page).toHaveURL(`${SITE}/contact`);

  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(`${SITE}/en/contact`);
  const form = plain.locator('form[action="/api/forms/contact-form"]');
  await form.locator('input[name="name"]').fill('Ann Visitor');
  await form.locator('input[name="email"]').fill('ann@example.com');
  await expect(form.locator('input[name="consent"]')).toHaveCount(1);
  await form.getByRole('checkbox').check();
  await form.getByRole('button').click();
  await expect(plain).toHaveURL(`${SITE}/en/contact#contact-form-sent`);
  await context.close();

  const list = await (await request.get(`${ORIGIN}/api/stores/${storeId}/forms`, { headers: await auth() })).json();
  expect(list.items[0]).toMatchObject({ formKey: 'contact-form', locale: 'en' });
});

test('the owner removes the language and its addresses answer 404 at once', async ({ request }) => {
  const refused = await request.delete(`${ORIGIN}/api/stores/${storeId}/locales/en`, { headers: await auth() });
  expect(refused.status()).toBe(400);
  expect((await request.get(`${SITE}/en/contact`, { maxRedirects: 0 })).status()).toBe(200);

  const removed = await request.delete(`${ORIGIN}/api/stores/${storeId}/locales/en`, { headers: await auth(), data: { confirm: true } });
  expect(removed.status()).toBe(200);
  expect((await request.get(`${SITE}/en/contact`, { maxRedirects: 0 })).status()).toBe(404);
});
