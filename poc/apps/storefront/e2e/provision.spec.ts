import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const token = (tenantId: string) => signToken({ sub: `user-${tenantId}`, tenantId, role: 'tenant' });

async function api(request: APIRequestContext, tenantId: string, method: 'get' | 'post' | 'put' | 'delete', path: string, data?: unknown) {
  const res = await request[method](`${ORIGIN}${path}`, {
    headers: { authorization: `Bearer ${await token(tenantId)}` },
    data,
  });
  const text = await res.text();
  return { status: res.status(), body: text ? JSON.parse(text) : null };
}

const hostGet = (request: APIRequestContext, sub: string) =>
  request.get(`${ORIGIN}/`, { headers: { host: `${sub}.localhost:3100` }, maxRedirects: 0 });


const withHeroTitle = <T extends { type: string; props: Record<string, unknown> }>(content: T[], title: string): T[] =>
  content.map((c) =>
    c.type === 'HeroSection'
      ? { ...c, props: { ...c.props, children: (c.props.children as { props: Record<string, unknown> }[]).map((child, i) => (i === 0 ? { ...child, props: { ...child.props, text: title } } : child)) } }
      : c,
  );

const publish = async (request: APIRequestContext, tenantId: string, storeId: string) =>
  expect((await api(request, tenantId, 'post', `/api/stores/${storeId}/publish`)).status).toBe(200);

const input = (subdomain: string) => ({ name: subdomain, subdomain, templateId: 'tpl-fashion' });

test('provisioning "new-shop" makes new-shop.localhost serve the template\'s home without a rebuild', async ({ request }) => {
  expect((await hostGet(request, 'new-shop')).status()).toBe(404);

  const job = await api(request, 'tenant-a', 'post', '/api/provision', input('new-shop'));
  expect(job.status).toBe(202);
  expect(job.body.status).toBe('done');

  const draft = await hostGet(request, 'new-shop');
  expect(draft.status()).toBe(404);
  const draftHtml = await draft.text();
  expect(draftHtml).toContain('ще не опубліковано'); // uk-input: the site's language
  expect(draftHtml).not.toContain('Нова колекція вже тут'); // uk-input: seed data
  expect((await api(request, 'tenant-a', 'get', `/api/stores/${job.body.storeId}/pages/home`)).status).toBe(200);

  await publish(request, 'tenant-a', job.body.storeId);
  const res = await hostGet(request, 'new-shop');
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('Нова колекція вже тут'); // uk-input: seed data
});

test('a failed job retries to done, rollback removes the host, and the subdomain is reusable', async ({ request }) => {
  const failed = await api(request, 'tenant-a', 'post', '/api/provision', { ...input('retry-shop'), failAt: 'clone_pages' });
  expect(failed.body.status).toBe('failed');
  expect((await hostGet(request, 'retry-shop')).status()).toBe(404);

  const done = await api(request, 'tenant-a', 'post', `/api/jobs/${failed.body.id}/retry`);
  expect(done.body.status).toBe('done');
  expect((await hostGet(request, 'retry-shop')).status()).toBe(404);
  await publish(request, 'tenant-a', done.body.storeId);
  expect((await hostGet(request, 'retry-shop')).status()).toBe(200);

  const rolled = await api(request, 'tenant-a', 'post', `/api/jobs/${failed.body.id}/rollback`);
  expect(rolled.body.status).toBe('rolled_back');
  expect((await hostGet(request, 'retry-shop')).status()).toBe(404);

  const again = await api(request, 'tenant-a', 'post', '/api/provision', input('retry-shop'));
  expect(again.body.status).toBe('done');
  await publish(request, 'tenant-a', again.body.storeId);
  expect((await hostGet(request, 'retry-shop')).status()).toBe(200);
});

test('another tenant gets 403, a taken subdomain 409 and an unknown template 404', async ({ request }) => {
  const job = await api(request, 'tenant-a', 'post', '/api/provision', input('private-shop'));
  expect((await api(request, 'tenant-b', 'get', `/api/jobs/${job.body.id}`)).status).toBe(403);
  expect((await api(request, 'tenant-b', 'post', `/api/jobs/${job.body.id}/rollback`)).status).toBe(403);
  expect((await api(request, 'tenant-b', 'post', '/api/provision', input('private-shop'))).status).toBe(409);
  expect((await api(request, 'tenant-a', 'post', '/api/provision', { ...input('other-shop'), templateId: 'nope' })).status).toBe(404);
});

test('deleting a store stops its host and lists the run history before that', async ({ request }) => {
  const job = await api(request, 'tenant-b', 'post', '/api/provision', input('gone-shop'));
  const history = await api(request, 'tenant-b', 'get', `/api/stores/${job.body.storeId}/history`);
  expect(history.body.runs).toMatchObject([{ kind: 'provision', status: 'done', version: null, by: 'user-tenant-b' }]);
  await publish(request, 'tenant-b', job.body.storeId);
  expect((await hostGet(request, 'gone-shop')).status()).toBe(200);

  expect((await api(request, 'tenant-a', 'delete', `/api/stores/${job.body.storeId}`)).status).toBe(403);
  expect((await api(request, 'tenant-b', 'delete', `/api/stores/${job.body.storeId}`)).status).toBe(204);
  expect((await hostGet(request, 'gone-shop')).status()).toBe(404);
});

test('a dedicated store migrates back to shared, and a rollback is the live run in its history', async ({ request }) => {
  const job = await api(request, 'tenant-a', 'post', '/api/provision', { ...input('tier-shop'), tier: 'dedicated' });
  expect(job.body.status).toBe('done');
  const storeId: string = job.body.storeId;
  const listed = async () =>
    ((await api(request, 'tenant-a', 'get', '/api/stores')).body.stores as { id: string }[]).find((s) => s.id === storeId);
  expect(await listed()).toMatchObject({ tier: 'dedicated', summary: { tier: 'dedicated', migratingTo: null } });

  const migrated = await api(request, 'tenant-a', 'post', `/api/stores/${storeId}/migrate`, { tier: 'shared' });
  expect(migrated.status).toBe(202);
  expect(migrated.body.status).toBe('done');
  expect(await listed()).toMatchObject({ tier: 'shared', summary: { tier: 'shared', migratingTo: null } });
  const history = async () => (await api(request, 'tenant-a', 'get', `/api/stores/${storeId}/history`)).body;
  expect((await history()).runs[0]).toMatchObject({ kind: 'migrate', status: 'done', tier: { from: 'dedicated', to: 'shared' } });

  const setBanner = async (title: string) => {
    const draft = (await api(request, 'tenant-a', 'get', `/api/stores/${storeId}/pages/home`)).body as {
      data: { content: { type: string; props: Record<string, unknown> }[]; root: unknown };
    };
    expect(draft.data.content.some((c) => c.type === 'HeroSection')).toBe(true);
    const content = withHeroTitle(draft.data.content, title);
    const saved = await api(request, 'tenant-a', 'put', `/api/stores/${storeId}/pages/home`, {
      data: { content, root: draft.data.root },
      source: 'editor',
    });
    expect(saved.status).toBe(200);
  };
  await setBanner('First version tier-shop');
  const first = await api(request, 'tenant-a', 'post', `/api/stores/${storeId}/publish`);
  expect(first.status).toBe(200);
  await setBanner('Second version tier-shop');
  expect((await api(request, 'tenant-a', 'post', `/api/stores/${storeId}/publish`)).status).toBe(200);
  expect(await (await hostGet(request, 'tier-shop')).text()).toContain('Second version tier-shop');

  expect((await api(request, 'tenant-a', 'post', `/api/stores/${storeId}/publish/${first.body.id}/rollback`)).status).toBe(200);
  const after = await history();
  expect(after.runs[0]).toMatchObject({ kind: 'rollback', status: 'done', version: first.body.version, live: true });
  expect(after.liveVersion).toBe(first.body.version);

  const html = await (await hostGet(request, 'tier-shop')).text();
  expect(html).toContain('First version tier-shop');
  expect(html).not.toContain('Second version tier-shop');
});
