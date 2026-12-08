import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { PATCH as rename } from '../route';
import { GET as history } from '../history/route';
import { POST as retry } from '../../../jobs/[jobId]/retry/route';
import { POST as rollback } from '../../../jobs/[jobId]/rollback/route';
import { POST as migrate } from '../migrate/route';
import { POST as subdomain } from './route';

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
    method: 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const change = (who: 'a' | 'b', storeId: string, body: Record<string, unknown>) =>
  call(subdomain, who, { storeId }, body);

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('PATCH /api/stores/:id', () => {
  it('renames with a trimmed name', async () => {
    const r = await call(rename, 'a', { storeId: 'store-a' }, { name: '  Fresh  ' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: 'store-a', name: 'Fresh', updatedBy: 'user-a' });
  });

  it('is 400 for an empty or 101-character name, 403 for another tenant, 404 unknown, 401 without a token', async () => {
    expect((await call(rename, 'a', { storeId: 'store-a' }, { name: '   ' })).status).toBe(400);
    expect((await call(rename, 'a', { storeId: 'store-a' }, { name: 'x'.repeat(101) })).status).toBe(400);
    expect((await call(rename, 'a', { storeId: 'store-a' }, {})).status).toBe(400);
    expect((await call(rename, 'b', { storeId: 'store-a' }, { name: 'N' })).status).toBe(403);
    expect((await call(rename, 'a', { storeId: 'nope' }, { name: 'N' })).status).toBe(404);
    expect((await call(rename, null, { storeId: 'store-a' }, { name: 'N' })).status).toBe(401);
  });
});

describe('POST /api/stores/:id/subdomain', () => {
  it('requires a token', async () => {
    expect((await call(subdomain, null, { storeId: 'store-a' }, { subdomain: 'x' })).status).toBe(401);
  });

  it('gives store-b3 an address and records the run', async () => {
    const r = await change('b', 'store-b3', { subdomain: 'b3-home' });
    expect(r.status).toBe(202);
    expect(r.body).toMatchObject({ kind: 'subdomain', status: 'done', subdomain: { from: '', to: 'b3-home' } });
    expect(revalidateTag).toHaveBeenCalledWith('store:store-b3', { expire: 0 });
    expect(await getData().domains.resolve('b3-home.localhost')).toEqual({ storeId: 'store-b3', tenantId: 'tenant-b' });
    const [newest] = (await call(history, 'b', { storeId: 'store-b3' })).body.runs;
    expect(newest).toMatchObject({ kind: 'subdomain', status: 'done', by: 'user-b', subdomain: { from: '', to: 'b3-home' }, tier: null });
  });

  it('moves store-b1: the old host stops resolving, the new one serves it', async () => {
    expect((await change('b', 'store-b1', { subdomain: 'b1-new' })).body.status).toBe('done');
    expect(await getData().domains.resolve('store-b1.localhost')).toBeNull();
    expect(await getData().domains.resolve('b1-new.localhost')).toMatchObject({ storeId: 'store-b1' });
  });

  it('is 409 for a taken or the current subdomain, 400 for an invalid one or a template', async () => {
    expect((await change('b', 'store-b1', { subdomain: 'store-b2' })).status).toBe(409);
    expect((await change('b', 'store-b1', { subdomain: 'store-b1' })).status).toBe(409);
    expect((await change('b', 'store-b1', { subdomain: 'Bad_Name' })).status).toBe(400);
    expect((await change('b', 'store-b1', {})).status).toBe(400);
    const tpl = signToken({ sub: 'p', tenantId: 'platform', role: 'platform' });
    const req = new Request('http://x', {
      method: 'POST',
      headers: { authorization: `Bearer ${await tpl}` },
      body: JSON.stringify({ subdomain: 'tpl' }),
    });
    const res = await subdomain(req, { params: Promise.resolve({ storeId: 'tpl-fashion' }) } as never);
    expect(res.status).toBe(400);
  });

  it('is 409 while a migration of the store runs', async () => {
    const stores = getData().stores;
    const setTier = stores.setTier.bind(stores);
    let release!: () => void;
    let reached!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const atStep = new Promise<void>((r) => (reached = r));
    stores.setTier = async (...a) => {
      reached();
      await gate;
      return setTier(...a);
    };
    const running = call(migrate, 'a', { storeId: 'store-a' }, { tier: 'dedicated' });
    await atStep;
    expect((await change('a', 'store-a', { subdomain: 'a-new' })).status).toBe(409);
    release();
    expect((await running).body.status).toBe('done');
  });

  it('is 403 for another tenant and 404 for an unknown store', async () => {
    expect((await change('a', 'store-b1', { subdomain: 'b1-new' })).status).toBe(403);
    expect((await change('a', 'nope', { subdomain: 'a-new' })).status).toBe(404);
  });

  it('failAt release_subdomain fails the job, a retry finishes it, and a rollback is refused', async () => {
    const failed = await change('a', 'store-a', { subdomain: 'a-new', failAt: 'release_subdomain' });
    expect(failed.body.status).toBe('failed');
    const done = await call(retry, 'a', { jobId: failed.body.id }, {});
    expect(done.body.status).toBe('done');
    expect((await call(rollback, 'a', { jobId: done.body.id }, {})).status).toBe(409);
    expect((await change('a', 'store-a', { subdomain: 'a-x', failAt: 'publish' })).status).toBe(400);
  });
});
