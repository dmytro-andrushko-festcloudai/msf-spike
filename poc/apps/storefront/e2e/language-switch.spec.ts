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

test('on a phone the languages are in the menu panel, the footer list stays in the window, and the links are in the page without script', async ({ page, browser, request }) => {
  const inWindow = (locator: import('@playwright/test').Locator) =>
    expect.poll(async () => {
      const box = (await locator.boundingBox())!;
      const view = page.viewportSize()!;
      return box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height;
    }, 'the list sits inside the window once it is placed').toBe(true);
  const html = await (await request.get(`${SITE}/contact`)).text();
  expect(html).toMatch(/<a href="\/en\/contact"[^>]*hreflang="en"/i);

  for (const width of [390, 820]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${SITE}/contact`);
    await expect(page.locator('#msf-portal')).toHaveCount(1);
    const burger = page.locator('[data-site-header] [data-header-burger]');
    await burger.click();
    const panel = page.getByRole('dialog', { name: 'Меню' }); // uk-input
    await expect(panel.getByRole('navigation', { name: 'Мова' })).toBeVisible(); // uk-input
    await expect(panel.getByRole('link', { name: 'English' })).toBeVisible();
    await page.screenshot({ path: `${process.env.MSF_SHOTS ?? 'test-results'}/drawer-languages-${width}.png` });
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(burger).toBeFocused();

    await page.locator('footer [data-language-trigger]').scrollIntoViewIfNeeded();
    await page.locator('footer [data-language-trigger]').click();
    const list = page.locator('[data-language-list]');
    await expect(list.getByRole('link', { name: 'English' })).toBeVisible();
    expect(await list.evaluate((el) => !!el.closest('#msf-portal'))).toBe(true);
    await inWindow(list);
    await page.screenshot({ path: `${process.env.MSF_SHOTS ?? 'test-results'}/language-menu-${width}.png` });
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
  }

  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } });
  const plain = await context.newPage();
  await plain.goto(`${SITE}/contact`);
  await expect(plain.locator('footer [data-language-links]').getByRole('link', { name: 'English' })).toBeVisible();
  await expect(plain.locator('footer [data-language-trigger]')).toBeHidden();
  await context.close();
});

test('the owner removes the language and its addresses answer 404 at once', async ({ request }) => {
  const refused = await request.delete(`${ORIGIN}/api/stores/${storeId}/locales/en`, { headers: await auth() });
  expect(refused.status()).toBe(400);
  expect((await request.get(`${SITE}/en/contact`, { maxRedirects: 0 })).status()).toBe(200);

  const removed = await request.delete(`${ORIGIN}/api/stores/${storeId}/locales/en`, { headers: await auth(), data: { confirm: true } });
  expect(removed.status()).toBe(200);
  expect((await request.get(`${SITE}/en/contact`, { maxRedirects: 0 })).status()).toBe(404);
});
