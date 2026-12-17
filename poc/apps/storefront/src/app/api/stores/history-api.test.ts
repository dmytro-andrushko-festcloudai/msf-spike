import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../lib/auth';
import { getData, getJobs } from '../../../lib/data';
import { GET as listStores } from './route';
import { DELETE as deleteStore } from './[storeId]/route';
import { GET as history } from './[storeId]/history/route';
import { PUT as putPage } from './[storeId]/pages/[slug]/route';
import { GET as listVersions, POST as publish } from './[storeId]/publish/route';
import { POST as rollback } from './[storeId]/publish/[versionId]/rollback/route';
import { POST as provision } from '../provision/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: keyof typeof tokens | null,
  params: Record<string, string> = {},
  opts: { method?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request('http://x/api/test', {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const draft = { data: { content: [], root: { props: { title: 'New' } } } };
type Listed = { id: string; summary: Record<string, unknown> };
const summaryOf = async (who: 'a' | 'b', id: string) =>
  ((await call(listStores, who)).body.stores as Listed[]).find((s) => s.id === id)?.summary;

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('store summary in GET /api/stores', () => {
  it('reports the live version and no draft for a seeded store', async () => {
    expect(await summaryOf('a', 'store-a')).toMatchObject({
      status: 'published',
      publishedVersion: '0.0.3',
      draftVersion: null,
      updatedBy: 'user-a',
    });
  });

  it('records the token user as the author of a draft and of a publish', async () => {
    await call(putPage, 'a', { storeId: 'store-a', slug: 'home' }, { method: 'PUT', body: draft });
    expect(await summaryOf('a', 'store-a')).toMatchObject({ draftVersion: '0.0.4', updatedBy: 'user-a' });
    const r = await call(publish, 'a', { storeId: 'store-a' }, { method: 'POST' });
    expect(r.body).toMatchObject({ number: 4, version: '0.0.4', createdBy: 'user-a' });
    expect(await summaryOf('a', 'store-a')).toMatchObject({ publishedVersion: '0.0.4', draftVersion: null });
    const versions = (await call(listVersions, 'a', { storeId: 'store-a' })).body.versions;
    expect(versions.map((v: { version: string }) => v.version)).toEqual(['0.0.4', '0.0.3', '0.0.2', '0.0.1']);
  });
});

describe('GET /api/stores/:id/history', () => {
  it('returns the provisioning run of a new store, which holds no version, and its first publish', async () => {
    const job = (await call(provision, 'b', {}, { method: 'POST', body: { name: 'H', subdomain: 'hist-api', templateId: 'tpl-fashion' } })).body;
    await call(publish, 'b', { storeId: job.storeId }, { method: 'POST' });
    const r = await call(history, 'b', { storeId: job.storeId });
    expect(r.status).toBe(200);
    expect(r.body.runs.map((x: { kind: string; version: string; by: string }) => [x.kind, x.version, x.by])).toEqual([
      ['publish', '0.0.1', 'user-b'],
      ['provision', null, 'user-b'],
    ]);
  });

  it('marks the rollback live and returns the live version, newest first', async () => {
    const versions = (await call(listVersions, 'a', { storeId: 'store-a' })).body.versions as { id: string; version: string }[];
    const first = versions.find((v) => v.version === '0.0.1')!;
    await call(publish, 'a', { storeId: 'store-a' }, { method: 'POST' });
    await call(rollback, 'a', { storeId: 'store-a', versionId: first.id }, { method: 'POST' });
    const r = await call(history, 'a', { storeId: 'store-a' });
    expect(r.body.liveVersion).toBe('0.0.1');
    const runs = r.body.runs as { kind: string; version: string; live: boolean }[];
    expect(runs.map((x) => x.kind).slice(0, 2)).toEqual(['rollback', 'publish']);
    expect(runs.filter((x) => x.live)).toMatchObject([{ kind: 'rollback', version: '0.0.1' }]);
  });

  it('is 403 for another tenant and 401 without a token', async () => {
    expect((await call(history, 'a', { storeId: 'store-b1' })).status).toBe(403);
    expect((await call(history, null, { storeId: 'store-b1' })).status).toBe(401);
  });
});

describe('DELETE /api/stores/:id', () => {
  it('removes the store and its host for the owner and revalidates', async () => {
    const r = await call(deleteStore, 'b', { storeId: 'store-b2' }, { method: 'DELETE' });
    expect(r.status).toBe(204);
    expect(await getData().domains.resolve('store-b2.localhost')).toBeNull();
    expect((await call(listStores, 'b')).body.stores.map((s: { id: string }) => s.id)).toEqual(['store-b1', 'store-b3', 'site-b4']);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-b2', { expire: 0 });
  });

  it('is 403 for another tenant and writes nothing', async () => {
    expect((await call(deleteStore, 'a', { storeId: 'store-b2' }, { method: 'DELETE' })).status).toBe(403);
    expect(await getData().domains.resolve('store-b2.localhost')).not.toBeNull();
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('is 404 for an unknown store', async () => {
    expect((await call(deleteStore, 'b', { storeId: 'nope' }, { method: 'DELETE' })).status).toBe(404);
  });

  it('is 409 while a provisioning job for the store is running', async () => {
    const jobs = getJobs();
    vi.spyOn(jobs, 'list').mockResolvedValueOnce([
      { id: 'j', kind: 'provision', tenantId: 'tenant-b', storeId: 'store-b2', status: 'running', createdAt: '', createdBy: 'user-b', steps: [] },
    ]);
    expect((await call(deleteStore, 'b', { storeId: 'store-b2' }, { method: 'DELETE' })).status).toBe(409);
    expect(await getData().domains.resolve('store-b2.localhost')).not.toBeNull();
  });
});
