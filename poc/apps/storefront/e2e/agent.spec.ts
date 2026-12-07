import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const origin = 'http://localhost:3100';
const bearer = async (tenantId: string) => ({
  authorization: `Bearer ${await signToken({ sub: `u-${tenantId}`, tenantId, role: 'tenant' })}`,
});
const generate = async (request: APIRequestContext, tenantId: string, storeId: string) =>
  request.post(`${origin}/api/agent/generate`, {
    headers: await bearer(tenantId),
    data: { storeId, slug: 'home', prompt: 'landing' },
  });

// React streams preload hints and the flight payload in timing-dependent order, so they are dropped before comparing.
const stable = (html: string) =>
  html.replace(/<link rel="preload"[^>]*>/g, '').replace(/<script>self\.__next_f\.push[\s\S]*?<\/script>/g, '');

test('agent writes a draft only; the public page is unchanged until publish', async ({ request }) => {
  const url = `${origin}/api/stores/store-a/pages/home`;
  const headers = await bearer('tenant-a');
  const original = (await (await request.get(url, { headers })).json()) as { data: unknown };
  const publish = async () => {
    const r = await request.post(`${origin}/api/stores/store-a/publish`, { headers });
    expect(r.status()).toBe(200);
  };
  const publicHtml = async () =>
    stable(await (await request.get(`${origin}/`, { headers: { host: 'store-a.localhost:3100' } })).text());

  await publish();
  await publicHtml();
  const before = await publicHtml();
  try {
    const res = await generate(request, 'tenant-a', 'store-a');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.result.ok).toBe(true);

    const draft = (await (await request.get(url, { headers })).json()) as { id: string; source: string };
    expect(draft.source).toBe('agent_generated');
    expect(draft.id).toBe(body.revisionId);
    expect(await publicHtml()).toBe(before);

    await publish();
    expect(await publicHtml()).not.toBe(before);
  } finally {
    await request.put(url, { headers, data: { data: original.data, source: 'editor' } });
    await publish();
  }
});

test('a foreign tenant gets 403', async ({ request }) => {
  expect((await generate(request, 'tenant-b', 'store-a')).status()).toBe(403);
});
