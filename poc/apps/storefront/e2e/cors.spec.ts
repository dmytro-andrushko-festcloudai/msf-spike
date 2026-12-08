import { expect, test } from '@playwright/test';

const STOREFRONT = 'http://localhost:3100';
const HARNESS = 'http://127.0.0.1:3101';

test('GET /api/blocks echoes the allowed origin and nothing else', async ({ request }) => {
  const res = await request.get(`${STOREFRONT}/api/blocks`, { headers: { origin: HARNESS } });
  expect(res.status()).toBe(200);
  expect(res.headers()['access-control-allow-origin']).toBe(HARNESS);
  expect(res.headers()['access-control-allow-credentials']).toBeUndefined();
  expect(res.headers()['vary']).toContain('Origin');
});

test('preflight from the allowed origin gets 204 with the fixed headers', async ({ request }) => {
  const res = await request.fetch(`${STOREFRONT}/api/stores`, {
    method: 'OPTIONS',
    headers: { origin: HARNESS, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' },
  });
  expect(res.status()).toBe(204);
  const h = res.headers();
  expect(h['access-control-allow-origin']).toBe(HARNESS);
  expect(h['access-control-allow-methods']).toBe('GET, POST, PUT, PATCH, DELETE, OPTIONS');
  expect(h['access-control-allow-headers']).toBe('Authorization, Content-Type');
  expect(h['access-control-max-age']).toBe('600');
  expect(h['access-control-allow-credentials']).toBeUndefined();
});

test('other origins get no CORS headers, preflight included', async ({ request }) => {
  const get = await request.get(`${STOREFRONT}/api/blocks`, { headers: { origin: 'https://evil.example' } });
  expect(get.headers()['access-control-allow-origin']).toBeUndefined();
  const pre = await request.fetch(`${STOREFRONT}/api/blocks`, {
    method: 'OPTIONS',
    headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' },
  });
  expect(pre.status()).toBe(403);
  expect(pre.headers()['access-control-allow-origin']).toBeUndefined();
  expect(pre.headers()['access-control-allow-methods']).toBeUndefined();
});

test('a page on the allowed origin can read the API cross-origin; a foreign origin cannot', async ({ page }) => {
  await page.goto(`${HARNESS}/`);
  const ok = await page.evaluate(async (u) => (await fetch(u, { headers: { authorization: 'Bearer x' } })).status, `${STOREFRONT}/api/blocks`);
  expect(ok).toBe(200);
  await page.route('http://evil.test/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' }),
  );
  await page.goto('http://evil.test/');
  const blocked = await page.evaluate((u) => fetch(u).then(() => 'read', () => 'blocked'), `${STOREFRONT}/api/blocks`);
  expect(blocked).toBe('blocked');
});
