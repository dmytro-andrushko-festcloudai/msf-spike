import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { GET as listStores } from '../stores/route';
import { GET as listJobs } from '../jobs/route';
import { GET as getJob } from '../jobs/[jobId]/route';
import { POST as retry } from '../jobs/[jobId]/retry/route';
import { POST as rollback } from '../jobs/[jobId]/rollback/route';
import { POST as provision } from './route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: keyof typeof tokens | null,
  opts: { params?: Record<string, string>; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request('http://x/api/test', {
    method: opts.body === undefined ? 'GET' : 'POST',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) } as never);
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() };
}

const body = { name: 'Shop', subdomain: 'api-shop', templateId: 'tpl-fashion' };

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('provisioning API', () => {
  it('requires a token', async () => {
    expect((await call(provision, null, { body })).status).toBe(401);
    expect((await call(listJobs, null)).status).toBe(401);
  });

  it('provisions with 202, revalidates the store and scopes jobs to the token tenant', async () => {
    const r = await call(provision, 'a', { body });
    expect(r.status).toBe(202);
    expect(r.cache).toBe('no-store');
    expect(r.body.status).toBe('done');
    expect(r.body.tenantId).toBe('tenant-a');
    expect(r.body.steps.map((s: { name: string }) => s.name)).toEqual(['create_store', 'clone_pages', 'assign_subdomain']);
    expect(r.body.versionId).toBeUndefined();
    expect(revalidateTag).toHaveBeenCalledWith(`store:${r.body.storeId}`, { expire: 0 });

    const params = { jobId: r.body.id };
    expect((await call(getJob, 'a', { params })).body).toEqual(r.body);
    expect((await call(getJob, 'b', { params })).status).toBe(403);
    expect((await call(getJob, 'a', { params: { jobId: '__proto__' } })).status).toBe(404);
    const own = (await call(listJobs, 'a')).body.jobs as { id: string; tenantId: string }[];
    expect(own.map((j) => j.id)).toContain(r.body.id);
    expect(own.every((j) => j.tenantId === 'tenant-a')).toBe(true);
    const other = (await call(listJobs, 'b')).body.jobs as { id: string }[];
    expect(other.map((j) => j.id)).not.toContain(r.body.id);
  });

  it('maps conflicts, unknown templates and bad input', async () => {
    expect((await call(provision, 'a', { body: { ...body, subdomain: 'store-a' } })).status).toBe(409);
    expect((await call(provision, 'a', { body: { ...body, templateId: 'nope' } })).status).toBe(404);
    expect((await call(provision, 'a', { body: { ...body, name: '' } })).status).toBe(400);
    expect((await call(provision, 'a', { body: { ...body, failAt: 'explode' } })).status).toBe(400);
  });

  it('provisions a store on the requested tier, shared by default, and lists it with its tier', async () => {
    const dedicated = await call(provision, 'a', { body: { ...body, tier: 'dedicated' } });
    expect(dedicated.status).toBe(202);
    const shared = await call(provision, 'a', { body: { ...body, subdomain: 'api-shared' } });
    const stores = (await call(listStores, 'a')).body.stores as { id: string; tier: string; summary: { tier: string } }[];
    const tierOf = (id: string) => stores.find((s) => s.id === id);
    expect(tierOf(dedicated.body.storeId)).toMatchObject({ tier: 'dedicated', summary: { tier: 'dedicated', migratingTo: null } });
    expect(tierOf(shared.body.storeId)).toMatchObject({ tier: 'shared', summary: { tier: 'shared', migratingTo: null } });
  });

  it('rejects an unknown tier with 400 and starts no job', async () => {
    const storesBefore = (await getData().stores.list('tenant-a')).length;
    const jobsBefore = (await call(listJobs, 'a')).body.jobs;
    const r = await call(provision, 'a', { body: { ...body, tier: 'gold' } });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('Invalid tier');
    expect((await call(listJobs, 'a')).body.jobs).toEqual(jobsBefore);
    expect((await getData().stores.list('tenant-a')).length).toBe(storesBefore);
  });

  it('retries a failed job and rolls back', async () => {
    const failed = await call(provision, 'a', { body: { ...body, failAt: 'clone_pages' } });
    expect(failed.body.status).toBe('failed');
    const params = { jobId: failed.body.id };
    expect((await call(retry, 'b', { params, body: {} })).status).toBe(403);
    const done = await call(retry, 'a', { params, body: {} });
    expect(done.body.status).toBe('done');
    expect(revalidateTag).toHaveBeenCalledWith(`store:${done.body.storeId}`, { expire: 0 });
    expect((await call(rollback, 'a', { params, body: {} })).body.status).toBe('rolled_back');
    expect((await call(retry, 'a', { params, body: {} })).status).toBe(409);
  });

  it('accepts failAt only where the environment allows it', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('POC_JWT_SECRET', 'poc-dev-secret-not-for-production');
    expect((await call(provision, 'a', { body: { ...body, failAt: 'assign_subdomain' } })).status).toBe(400);
    vi.stubEnv('POC_ALLOW_FAIL_AT', '1');
    expect((await call(provision, 'a', { body: { ...body, failAt: 'publish' } })).status).toBe(400);
    expect((await call(provision, 'a', { body: { ...body, failAt: 'assign_subdomain' } })).body.status).toBe('failed');
    vi.unstubAllEnvs();
  });
});
