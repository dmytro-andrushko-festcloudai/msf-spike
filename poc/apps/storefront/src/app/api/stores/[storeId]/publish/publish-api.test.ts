import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { GET as listStores } from '../../route';
import { PUT as putPage } from '../pages/[slug]/route';
import { GET as listRevisions } from '../pages/[slug]/revisions/route';
import { POST as publish } from './route';
import { POST as rollback } from './[versionId]/rollback/route';
import { GET as diff } from './[versionId]/diff/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: keyof typeof tokens | null,
  params: Record<string, string> = {},
  opts: { method?: string; body?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request('http://x/api/test', { method: opts.method ?? 'GET', headers, body: opts.body });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const store = { storeId: 'store-a' };
const edit = (slug: string, title: string) =>
  call(putPage, 'a', { ...store, slug }, { method: 'PUT', body: JSON.stringify({ data: { content: [], root: { props: { title } } } }) });
const post = (who: 'a' | 'b' | null, body?: unknown, storeId = 'store-a') =>
  call(publish, who, { storeId }, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const titles = async () =>
  Object.fromEntries(
    await Promise.all(
      ['home', 'about'].map(async (s) => [s, (await getData().pages.getPublished('store-a', s, 'uk'))?.data.root.props.title] as const),
    ),
  );

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('POST /api/stores/:id/publish with a selection', () => {
  it('without a body or with an empty object publishes everything', async () => {
    await edit('home', 'H1');
    await edit('about', 'A1');
    expect((await post('a')).status).toBe(200);
    expect(await titles()).toEqual({ home: 'H1', about: 'A1' });
    await edit('home', 'H2');
    await edit('about', 'A2');
    expect((await post('a', {})).status).toBe(200);
    expect(await titles()).toEqual({ home: 'H2', about: 'A2' });
  });

  it('publishes only the chosen page, keeps the other draft and revalidates', async () => {
    const before = await titles();
    await edit('home', 'H1');
    await edit('about', 'A1');
    const r = await post('a', { pages: [{ slug: 'home', locale: 'uk' }], theme: false });
    expect(r.status).toBe(200);
    expect(r.body.basedOnId).toBeTypeOf('string');
    expect(await titles()).toEqual({ home: 'H1', about: before.about });
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
  });

  it.each([
    ['pages is not a list', { pages: 'home' }],
    ['a page lacks a locale', { pages: [{ slug: 'home' }] }],
    ['theme is not a boolean', { theme: 'no' }],
    ['a page is unknown', { pages: [{ slug: 'nope', locale: 'uk' }] }],
    ['settings is not a boolean', { settings: 'no' }],
    ['there is nothing to publish', { pages: [], theme: false, settings: false }],
  ])('is 400 when %s, writing and revalidating nothing', async (_, body) => {
    const versions = (await getData().publish.list('tenant-a', 'store-a')).length;
    expect((await post('a', body)).status).toBe(400);
    expect((await getData().publish.list('tenant-a', 'store-a')).length).toBe(versions);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('is 400 for a body that is not JSON, 403 for another tenant, 401 without a token', async () => {
    expect((await call(publish, 'a', store, { method: 'POST', body: '{' })).status).toBe(400);
    expect((await post('b', { pages: [] })).status).toBe(403);
    expect((await post(null)).status).toBe(401);
    expect((await post('a', undefined, 'nope')).status).toBe(404);
  });
});

describe('the draft badge after a selective publish', () => {
  const draftVersion = async () =>
    ((await call(listStores, 'a')).body.stores as { id: string; summary: { draftVersion: string | null } }[]).find(
      (x) => x.id === 'store-a',
    )?.summary.draftVersion;

  it('stays set while a page is still changed and clears after a full publish', async () => {
    await edit('home', 'H1');
    await edit('about', 'A1');
    expect((await post('a', { pages: [{ slug: 'home', locale: 'uk' }] })).status).toBe(200);
    expect(await draftVersion()).toBe('0.0.5');
    expect((await post('a')).status).toBe(200);
    expect(await draftVersion()).toBeNull();
  });
});

describe('theme-only publish of a store that was never published', () => {
  it('is 400 Nothing to publish', async () => {
    const created = await getData().stores.create('tenant-a', { name: 'N', subdomain: 'theme-only', templateId: 'tpl-fashion' }, 'user-a');
    const r = await post('a', { pages: [], theme: true }, created.id);
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('Nothing to publish');
  });
});

describe('GET /api/stores/:id/publish/:versionId/diff', () => {
  const versionIds = async () => (await getData().publish.list('tenant-a', 'store-a')).map((v) => v.id);

  it('compares a version with the current one', async () => {
    const [, , first] = await versionIds();
    await edit('home', 'Changed');
    await post('a');
    const r = await call(diff, 'a', { ...store, versionId: first! });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ from: 4, to: 1, theme: 'same' });
    expect(r.body.pages).toContainEqual({ slug: 'home', locale: 'uk', change: 'changed' });
    const [current] = await versionIds();
    expect((await call(diff, 'a', { ...store, versionId: current! })).body.pages).toEqual([]);
  });

  it('is 404 for an unknown version or store, 403 for another tenant, 401 without a token', async () => {
    const [current] = await versionIds();
    expect((await call(diff, 'a', { ...store, versionId: 'nope' })).status).toBe(404);
    expect((await call(diff, 'a', { storeId: 'nope', versionId: current! })).status).toBe(404);
    expect((await call(diff, 'b', { ...store, versionId: current! })).status).toBe(403);
    expect((await call(diff, null, { ...store, versionId: current! })).status).toBe(401);
  });
});

describe('rollback to the live version', () => {
  it('is 409 with a message and revalidates nothing', async () => {
    const current = (await getData().publish.current('tenant-a', 'store-a'))!;
    const r = await call(rollback, 'a', { ...store, versionId: current }, { method: 'POST' });
    expect(r).toEqual({ status: 409, body: { error: 'Version is already live' } });
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe('store summary and revision versions', () => {
  it('reports themeChanged in the store list', async () => {
    const stores = (await call(listStores, 'a')).body.stores as { id: string; summary: { themeChanged: boolean } }[];
    expect(stores.find((s) => s.id === 'store-a')?.summary.themeChanged).toBe(false);
  });

  it('lists the versions of each revision after a selective publish', async () => {
    const before = ((await call(listRevisions, 'a', { ...store, slug: 'home' })).body as { versions: string[] }[])[0]!.versions;
    await edit('home', 'H1');
    await post('a', { pages: [{ slug: 'home', locale: 'uk' }] });
    const list = (await call(listRevisions, 'a', { ...store, slug: 'home' })).body as { isDraft: boolean; versions: string[] }[];
    expect(list[0]).toMatchObject({ isDraft: true, versions: ['0.0.4'] });
    expect(list[1]?.versions).toEqual(before);
  });
});

describe('the cache of a site that goes into or out of maintenance', () => {
  const closed = (on: boolean) => getData().stores.updateSettings('tenant-a', 'store-a', { maintenance: { enabled: on } }, 'user-a');

  it('is reset by a publish of the settings alone, in both directions', async () => {
    await closed(true);
    expect((await post('a', { pages: [], theme: false, settings: true })).status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect(await getData().pages.getLiveSettings('store-a')).toMatchObject({ maintenance: { enabled: true } });
    vi.mocked(revalidateTag).mockClear();
    await closed(false);
    expect((await post('a', { pages: [], theme: false, settings: true })).status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect((await getData().pages.getLiveSettings('store-a'))?.maintenance).toBeUndefined();
  });

  it('is reset by a rollback to a version with or without it', async () => {
    const open = (await getData().publish.current('tenant-a', 'store-a'))!;
    await closed(true);
    await post('a', { pages: [], theme: false, settings: true });
    const shut = (await getData().publish.current('tenant-a', 'store-a'))!;
    vi.mocked(revalidateTag).mockClear();
    expect((await call(rollback, 'a', { ...store, versionId: open }, { method: 'POST' })).status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect((await getData().pages.getLiveSettings('store-a'))?.maintenance).toBeUndefined();
    vi.mocked(revalidateTag).mockClear();
    expect((await call(rollback, 'a', { ...store, versionId: shut }, { method: 'POST' })).status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect(await getData().pages.getLiveSettings('store-a')).toMatchObject({ maintenance: { enabled: true } });
  });

  it('is not reset by a publish of another tenant, which is refused', async () => {
    await closed(true);
    expect((await post('b', { settings: true })).status).toBe(403);
    expect(revalidateTag).not.toHaveBeenCalled();
    expect(await getData().pages.getLiveSettings('store-a')).not.toMatchObject({ maintenance: { enabled: true } });
  });
});
