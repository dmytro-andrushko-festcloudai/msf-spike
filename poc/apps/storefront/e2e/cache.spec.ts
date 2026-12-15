import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const A = { id: 'store-a', host: 'store-a.localhost:3100', token: () => signToken({ sub: 'u-a', tenantId: 'tenant-a', role: 'tenant' }) };
const B = { id: 'store-b1', host: 'store-b1.localhost:3100', token: () => signToken({ sub: 'u-b', tenantId: 'tenant-b', role: 'tenant' }) };
type Site = typeof A;

const auth = async (s: Site) => ({ authorization: `Bearer ${await s.token()}` });
// React streams preload hints and the flight payload in timing-dependent order and with varying attribute order
// (identical content, different bytes even for unchanged data), so those transport parts are dropped.
const stable = (html: string) =>
  html.replace(/<link rel="preload"[^>]*>/g, '').replace(/<script>self\.__next_f\.push[\s\S]*?<\/script>/g, '');

const home = async (request: APIRequestContext, s: Site) =>
  stable(await (await request.get(`${STOREFRONT}/`, { headers: { host: s.host } })).text());

const withHeroTitle = <T extends { type: string; props: Record<string, unknown> }>(content: T[], title: string): T[] =>
  content.map((c) =>
    c.type === 'HeroSection'
      ? { ...c, props: { ...c.props, children: (c.props.children as { props: Record<string, unknown> }[]).map((child, i) => (i === 0 ? { ...child, props: { ...child.props, text: title } } : child)) } }
      : c,
  );

async function setBanner(request: APIRequestContext, s: Site, title: string) {
  const url = `${STOREFRONT}/api/stores/${s.id}/pages/home`;
  const draft = (await (await request.get(url, { headers: await auth(s) })).json()) as {
    data: { content: { type: string; props: Record<string, unknown> }[]; root: unknown };
  };
  const content = withHeroTitle(draft.data.content, title);
  const saved = await request.put(url, { headers: await auth(s), data: { data: { content, root: draft.data.root }, source: 'editor' } });
  expect(saved.status()).toBe(200);
}

async function publish(request: APIRequestContext, s: Site): Promise<string> {
  const res = await request.post(`${STOREFRONT}/api/stores/${s.id}/publish`, { headers: await auth(s) });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { id: string }).id;
}

const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

test.beforeAll(async ({ request }) => {
  await publish(request, A);
  await publish(request, B);
  // The first render in a fresh server process is streamed differently from later ones.
  await home(request, A);
  await home(request, B);
});

test('publishing store-a changes store-a home but store-b1 home response is byte-identical before and after', async ({
  request,
}) => {
  const before = await home(request, B);
  expect(await home(request, B)).toBe(before);

  const title = unique('Only for A');
  await setBanner(request, A, title);
  await publish(request, A);

  expect(await home(request, A)).toContain(title);
  expect(await home(request, B)).toBe(before);
  expect(before).not.toContain(title);
});

test('same slug "home" in two stores never returns the other store\'s content after repeated requests', async ({
  request,
}) => {
  const titleA = unique('Content A');
  const titleB = unique('Content B');
  await setBanner(request, A, titleA);
  await setBanner(request, B, titleB);
  await publish(request, A);
  await publish(request, B);

  for (let i = 0; i < 6; i++) {
    for (const [site, own, other] of [
      [i % 2 ? A : B, i % 2 ? titleA : titleB, i % 2 ? titleB : titleA],
      [i % 2 ? B : A, i % 2 ? titleB : titleA, i % 2 ? titleA : titleB],
    ] as const) {
      const html = await home(request, site);
      expect(html, `${site.id} #${i}`).toContain(own);
      expect(html, `${site.id} #${i}`).not.toContain(other);
    }
  }
});

test('rollback restores previous content on the public host', async ({ request }) => {
  const first = unique('First version');
  const second = unique('Second version');
  await setBanner(request, A, first);
  const firstVersion = await publish(request, A);
  await setBanner(request, A, second);
  await publish(request, A);
  expect(await home(request, A)).toContain(second);

  const res = await request.post(`${STOREFRONT}/api/stores/${A.id}/publish/${firstVersion}/rollback`, {
    headers: await auth(A),
  });
  expect(res.status()).toBe(200);

  const html = await home(request, A);
  expect(html).toContain(first);
  expect(html).not.toContain(second);
});
