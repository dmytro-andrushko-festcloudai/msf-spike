import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'consent-site.localhost:3100';
const GA4 = 'G-TEST123456';
const PIXEL = '123456789012345';
const THIRD_PARTY = ['www.googletagmanager.com', 'connect.facebook.net'];
const token = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

const ours = (hostname: string) => hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1';

/** Every request to a host that is not ours is answered here with an empty script, so no third party is ever contacted. */
async function watchOutsideHosts(page: Page): Promise<Set<string>> {
  const hosts = new Set<string>();
  await page.route(
    (url) => !ours(url.hostname),
    (route) => {
      hosts.add(new URL(route.request().url()).hostname);
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    },
  );
  page.on('request', (req) => {
    const { hostname, protocol } = new URL(req.url());
    if ((protocol === 'http:' || protocol === 'https:') && !ours(hostname)) hosts.add(hostname);
  });
  return hosts;
}

test.beforeAll(async ({ request }: { request: APIRequestContext }) => {
  const headers = { authorization: `Bearer ${await token()}` };
  const provisioned = await request.post(`${ORIGIN}/api/provision`, {
    headers,
    data: { name: 'Consent site', subdomain: 'consent-site', templateId: 'tpl-business' },
  });
  const job = await provisioned.json();
  expect(job.status).toBe('done');
  const saved = await request.patch(`${ORIGIN}/api/stores/${job.storeId}`, {
    headers,
    data: { settings: { analytics: { ga4Id: GA4, metaPixelId: PIXEL } } },
  });
  expect(saved.status()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${job.storeId}/publish`, { headers, data: {} })).ok()).toBe(true);
});

const tracking = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    return { dataLayer: w.dataLayer !== undefined, fbq: w.fbq !== undefined, scripts: [...document.scripts].map((s) => s.src).filter(Boolean) };
  });

test('before a choice nothing is requested from a third party and no tracking object exists', async ({ page }) => {
  const hosts = await watchOutsideHosts(page);
  await page.goto(`http://${HOST}/`);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect([...hosts]).toEqual([]);
  const state = await tracking(page);
  expect(state.dataLayer).toBe(false);
  expect(state.fbq).toBe(false);
  expect(state.scripts.filter((src) => !ours(new URL(src).hostname))).toEqual([]);
});

test('Escape and a click outside leave the question open, and the first button has the focus', async ({ page }) => {
  await page.goto(`http://${HOST}/`);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  expect((await page.context().cookies()).find((c) => c.name === 'msf_consent')).toBeUndefined();
  await dialog.getByRole('button').nth(1).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: /^(Cookie settings|Ustawienia cookie)$/ })).toBeFocused();
});

test('declining loads nothing and the choice is kept on the next page', async ({ page }) => {
  const hosts = await watchOutsideHosts(page);
  await page.goto(`http://${HOST}/`);
  await page.getByRole('dialog').getByRole('button', { name: /^(Decline|\u0412\u0456\u0434\u0445\u0438\u043b\u0438\u0442\u0438|Odrzucam)$/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto(`http://${HOST}/contact`);
  await expect(page.locator('main')).not.toBeEmpty();
  await page.waitForLoadState('networkidle');
  expect([...hosts]).toEqual([]);
  expect((await tracking(page)).dataLayer).toBe(false);
  expect((await page.context().cookies()).find((c) => c.name === 'msf_consent')?.value).toBe('denied');
});

test('accepting loads only the two expected hosts, and the Pixel stub matches the standard snippet', async ({ page }) => {
  const hosts = await watchOutsideHosts(page);
  await page.goto(`http://${HOST}/`);
  await page.getByRole('dialog').getByRole('button').first().click();
  await expect.poll(() => [...hosts].sort()).toEqual([...THIRD_PARTY].sort());
  const state = await tracking(page);
  expect(state.dataLayer).toBe(true);
  expect(state.fbq).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { _fbq?: unknown })._fbq === (window as unknown as { fbq?: unknown }).fbq)).toBe(true);
  expect((await page.context().cookies()).find((c) => c.name === 'msf_consent')?.value).toBe('granted');
});

test('a visitor who accepted earlier gets the scripts on the next visit without a question', async ({ page, context }) => {
  await context.addCookies([{ name: 'msf_consent', value: 'granted', url: `http://${HOST}/` }]);
  const hosts = await watchOutsideHosts(page);
  await page.goto(`http://${HOST}/`);
  await expect.poll(() => [...hosts].sort()).toEqual([...THIRD_PARTY].sort());
  await expect(page.getByRole('dialog')).toBeHidden();
});
