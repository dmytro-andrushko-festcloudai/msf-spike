import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../lib/auth';
import { GET as listStores } from './route';
import { PATCH as patchStore } from './[storeId]/route';
import { GET as history } from './[storeId]/history/route';
import { POST as migrate } from './[storeId]/migrate/route';
import { GET as listJobs } from '../jobs/route';
import { POST as provision } from '../provision/route';
import { GET as listRuns } from '../runs/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: keyof typeof tokens | null,
  params: Record<string, string> = {},
  body?: unknown,
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request('http://x/api/test', {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

type Listed = { id: string; serveType: string; tier: string; summary: { serveType: string; profile: string } };
const listed = async (who: 'a' | 'b', id: string) =>
  ((await call(listStores, who)).body.stores as Listed[]).find((s) => s.id === id);
const upgrade = (who: 'a' | 'b' | null, storeId = 'site-b4', extra: Record<string, unknown> = {}) =>
  call(patchStore, who, { storeId }, { serveType: 'dynamic', ...extra });

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('static sites over the API', () => {
  it('lists site-b4 with its serve type and profile', async () => {
    expect(await listed('b', 'site-b4')).toMatchObject({
      serveType: 'static',
      tier: 'shared',
      summary: { serveType: 'static', profile: 'static-edge' },
    });
    expect((await listed('b', 'store-b1'))?.summary).toMatchObject({ serveType: 'dynamic', profile: 'dynamic-dedicated' });
  });

  it('provisions a static site from a static template, and refuses it a dedicated pool', async () => {
    const body = { name: 'Landing', subdomain: 'api-landing', templateId: 'tpl-landing' };
    const r = await call(provision, 'a', {}, body);
    expect(r.status).toBe(202);
    expect(await listed('a', r.body.storeId)).toMatchObject({ serveType: 'static', tier: 'shared', summary: { profile: 'static-edge' } });

    const before = (await call(listJobs, 'a')).body.jobs.length;
    const refused = await call(provision, 'a', {}, { ...body, subdomain: 'api-landing-2', tier: 'dedicated' });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe('A static site has no dedicated pool');
    expect((await call(listJobs, 'a')).body.jobs).toHaveLength(before);
  });

  it('is 409 for a migration of a static site', async () => {
    const r = await call(migrate, 'b', { storeId: 'site-b4' }, { tier: 'dedicated' });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('A static site runs on the static edge');
  });
});

describe('PATCH /api/stores/:id { serveType }', () => {
  it('upgrades a static site to dynamic with one convert run and revalidates it', async () => {
    const r = await upgrade('b');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: 'site-b4', serveType: 'dynamic', tier: 'shared', updatedBy: 'user-b' });
    expect(revalidateTag).toHaveBeenCalledWith('store:site-b4', { expire: 0 });
    expect((await listed('b', 'site-b4'))?.summary).toMatchObject({ serveType: 'dynamic', profile: 'dynamic-shared' });

    const runs = (await call(history, 'b', { storeId: 'site-b4' })).body.runs as { kind: string }[];
    expect(runs.filter((x) => x.kind === 'convert')).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      kind: 'convert',
      status: 'done',
      by: 'user-b',
      startedAt: r.body.updatedAt,
      steps: [{ name: 'convert', status: 'done' }],
    });
    const all = (await call(listRuns, 'b')).body.runs as { kind: string; storeId: string; jobId: string | null }[];
    expect(all.filter((x) => x.kind === 'convert')).toMatchObject([{ storeId: 'site-b4', jobId: null }]);

    const again = await upgrade('b');
    expect(again.status).toBe(409);
    expect((await call(history, 'b', { storeId: 'site-b4' })).body.runs.filter((x: { kind: string }) => x.kind === 'convert')).toHaveLength(1);
  });

  it('renames in the same request', async () => {
    const r = await upgrade('b', 'site-b4', { name: 'Studio' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ name: 'Studio', serveType: 'dynamic' });
  });

  it('is 409 for a dynamic store, 400 for another value, 403 for another tenant, 401 without a token', async () => {
    expect((await upgrade('b', 'store-b2')).status).toBe(409);
    for (const serveType of ['static', 'edge', null, 1]) {
      expect((await call(patchStore, 'b', { storeId: 'site-b4' }, { serveType })).status, String(serveType)).toBe(400);
    }
    expect((await upgrade('b', 'site-b4', { name: '  ' })).status).toBe(400);
    expect((await upgrade('a')).status).toBe(403);
    expect((await upgrade(null)).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
    expect((await listed('b', 'site-b4'))?.serveType).toBe('static');
  });
});
