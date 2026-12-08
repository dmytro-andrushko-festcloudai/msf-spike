import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { GET as listStores } from '../../route';
import { DELETE as deleteStore } from '../route';
import { GET as history } from '../history/route';
import { POST as retry } from '../../../jobs/[jobId]/retry/route';
import { POST as rollback } from '../../../jobs/[jobId]/rollback/route';
import { GET as listJobs } from '../../../jobs/route';
import { POST as provision } from '../../../provision/route';
import { POST as migrate } from './route';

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
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const toDedicated = (storeId = 'store-a', extra: Record<string, unknown> = {}) =>
  call(migrate, 'a', { storeId }, { body: { tier: 'dedicated', ...extra } });

type Listed = { id: string; tier: string; summary: { tier: string; migratingTo: string | null } };
const listed = async (id: string) => ((await call(listStores, 'a')).body.stores as Listed[]).find((s) => s.id === id);

/** Holds `stores.<method>` open until `release` is called; `reached` resolves once a call is waiting. */
function hold(method: 'setTier' | 'cloneTemplate') {
  const stores = getData().stores;
  const original = stores[method].bind(stores) as (...a: unknown[]) => Promise<void>;
  let release!: () => void;
  let reached!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const atStep = new Promise<void>((r) => (reached = r));
  (stores as unknown as Record<string, unknown>)[method] = async (...a: unknown[]) => {
    reached();
    await gate;
    return original(...a);
  };
  return { release, atStep };
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('POST /api/stores/:id/migrate', () => {
  it('requires a token', async () => {
    expect((await call(migrate, null, { storeId: 'store-a' }, { body: { tier: 'dedicated' } })).status).toBe(401);
  });

  it('moves a shared store to dedicated with a done migrate job and a migrate run in history', async () => {
    const r = await toDedicated();
    expect(r.status).toBe(202);
    expect(r.body).toMatchObject({ kind: 'migrate', status: 'done', tenantId: 'tenant-a', storeId: 'store-a' });
    expect(r.body.steps.map((s: { name: string; status: string }) => [s.name, s.status])).toEqual([
      ['prepare_pool', 'done'],
      ['switch_routing', 'done'],
      ['release_pool', 'done'],
    ]);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect(await listed('store-a')).toMatchObject({ tier: 'dedicated', summary: { tier: 'dedicated', migratingTo: null } });

    const [newest] = (await call(history, 'a', { storeId: 'store-a' })).body.runs;
    expect(newest).toMatchObject({ kind: 'migrate', status: 'done', attempt: 1, by: 'user-a', tier: { from: 'shared', to: 'dedicated' } });
    expect(newest.steps.map((s: { status: string }) => s.status)).toEqual(['done', 'done', 'done']);

    const jobs = (await call(listJobs, 'a')).body.jobs as { id: string; kind: string }[];
    expect(jobs.find((j) => j.id === r.body.id)?.kind).toBe('migrate');
    expect(jobs.every((j) => j.kind === 'provision' || j.kind === 'migrate')).toBe(true);
  });

  it('is 400 for the tier the store is already on, or an unknown tier', async () => {
    const same = await call(migrate, 'a', { storeId: 'store-a' }, { body: { tier: 'shared' } });
    expect(same.status).toBe(400);
    expect(same.body.error).toBe('Store is already on shared');
    expect((await call(migrate, 'a', { storeId: 'store-a' }, { body: { tier: 'gold' } })).status).toBe(400);
    expect((await toDedicated('store-a', { failAt: 'explode' })).status).toBe(400);
  });

  it('is 403 for another tenant and 404 for an unknown store, with no job started', async () => {
    const before = (await call(listJobs, 'b')).body.jobs;
    expect((await call(migrate, 'b', { storeId: 'store-a' }, { body: { tier: 'dedicated' } })).status).toBe(403);
    expect((await toDedicated('nope')).status).toBe(404);
    expect((await call(listJobs, 'b')).body.jobs).toEqual(before);
    expect((await listed('store-a'))?.tier).toBe('shared');
  });

  it('is 409 while a provisioning job of that store is running', async () => {
    const { release, atStep } = hold('cloneTemplate');
    const running = call(provision, 'a', {}, { body: { name: 'Shop', subdomain: 'busy-shop', templateId: 'tpl-fashion' } });
    await atStep;
    const job = ((await call(listJobs, 'a')).body.jobs as { storeId?: string; status: string }[]).find(
      (j) => j.status === 'running',
    );
    expect(job?.storeId).toBeTruthy();
    expect((await toDedicated(job!.storeId)).status).toBe(409);
    release();
    expect((await running).body.status).toBe('done');
    expect((await listed(job!.storeId!))?.tier).toBe('shared');
  });

  it('failAt prepare_pool leaves the store shared and the run failed', async () => {
    const r = await toDedicated('store-a', { failAt: 'prepare_pool' });
    expect(r.status).toBe(202);
    expect(r.body.status).toBe('failed');
    expect((await listed('store-a'))?.tier).toBe('shared');
    const [newest] = (await call(history, 'a', { storeId: 'store-a' })).body.runs;
    expect(newest).toMatchObject({ kind: 'migrate', status: 'failed' });
  });

  it('failAt release_pool leaves the store dedicated, and a retry finishes in a second attempt', async () => {
    const r = await toDedicated('store-a', { failAt: 'release_pool' });
    expect(r.body.status).toBe('failed');
    expect((await listed('store-a'))?.tier).toBe('dedicated');
    const done = await call(retry, 'a', { jobId: r.body.id }, { body: {} });
    expect(done.body.status).toBe('done');
    const runs = (await call(history, 'a', { storeId: 'store-a' })).body.runs;
    expect(runs.slice(0, 2)).toMatchObject([
      { kind: 'migrate', status: 'done', attempt: 2, tier: { from: 'shared', to: 'dedicated' } },
      { kind: 'migrate', status: 'failed', attempt: 1 },
    ]);
  });

  it('reports migratingTo while the job is running and null after', async () => {
    const { release, atStep } = hold('setTier');
    const running = toDedicated();
    await atStep;
    expect((await listed('store-a'))?.summary).toMatchObject({ tier: 'shared', migratingTo: 'dedicated' });
    release();
    expect((await running).body.status).toBe('done');
    expect((await listed('store-a'))?.summary).toMatchObject({ tier: 'dedicated', migratingTo: null });
  });

  it('blocks DELETE of the store while a migration runs', async () => {
    const { release, atStep } = hold('setTier');
    const running = toDedicated();
    await atStep;
    expect((await call(deleteStore, 'a', { storeId: 'store-a' }, { method: 'DELETE' })).status).toBe(409);
    expect((await toDedicated()).status).toBe(409);
    release();
    await running;
    expect(await getData().domains.resolve('store-a.localhost')).not.toBeNull();
  });

  it('refuses to roll back a migration job', async () => {
    const r = await toDedicated();
    const rolled = await call(rollback, 'a', { jobId: r.body.id }, { body: {} });
    expect(rolled.status).toBe(409);
    expect(rolled.body.error).toBe('Migration jobs cannot be rolled back');
    expect((await listed('store-a'))?.tier).toBe('dedicated');
  });
});
