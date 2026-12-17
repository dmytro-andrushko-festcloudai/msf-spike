import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'closed-site.localhost:3100';
const MESSAGE = 'Back at noon with fresh stock';
const token = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

let storeId = '';

async function auth(): Promise<Record<string, string>> {
  return { authorization: `Bearer ${await token()}` };
}

async function setMaintenance(request: APIRequestContext, enabled: boolean) {
  const res = await request.patch(`${ORIGIN}/api/stores/${storeId}`, {
    headers: await auth(),
    data: { settings: { maintenance: { enabled, text: MESSAGE } } },
  });
  expect(res.status()).toBe(200);
}

async function publish(request: APIRequestContext) {
  const res = await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} });
  expect(res.ok()).toBe(true);
}

const visit = (request: APIRequestContext, path: string) =>
  request.get(`${ORIGIN}${path}`, { headers: { host: HOST }, maxRedirects: 0 });

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, {
    headers: await auth(),
    data: { name: 'Closed site', subdomain: 'closed-site', templateId: 'tpl-business' },
  });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
  await publish(request);
});

test('a switch that is only in the draft does not close the live site', async ({ request }) => {
  await setMaintenance(request, true);
  expect((await visit(request, '/')).status()).toBe(200);
});

test('after publishing, every path of the site answers 503 with the owner message and no cache headers', async ({ request }) => {
  await publish(request);
  for (const path of ['/', '/contact', '/robots.txt', '/sitemap.xml', '/cart']) {
    const res = await visit(request, path);
    expect(res.status(), path).toBe(503);
    expect(res.headers()['retry-after'], path).toBe('3600');
    expect(res.headers()['cache-control'], path).toBe('no-store');
    expect(res.headers()['cache-tag'], path).toBeUndefined();
    expect(await res.text(), path).toContain(MESSAGE);
  }
  const form = await request.post(`${ORIGIN}/api/forms/contact-form`, { headers: { host: HOST }, data: {} });
  expect(form.status()).toBe(503);
  expect(form.headers()['retry-after']).toBe('3600');
});

test('the draft preview still works while the site is closed', async ({ request }) => {
  const link = await request.post(`${ORIGIN}/api/preview-links`, {
    headers: await auth(),
    data: { storeId, slug: 'home', scope: 'preview' },
  });
  const { url } = (await link.json()) as { url: string };
  const res = await request.get(`${ORIGIN}${url}`);
  expect(res.status()).toBe(200);
  expect(await res.text()).not.toContain(MESSAGE);
});

test('switching it off and publishing opens the site again', async ({ request }) => {
  await setMaintenance(request, false);
  expect((await visit(request, '/')).status()).toBe(503);
  await publish(request);
  const res = await visit(request, '/');
  expect(res.status()).toBe(200);
  expect(res.headers()['retry-after']).toBeUndefined();
  expect(await res.text()).not.toContain(MESSAGE);
});
