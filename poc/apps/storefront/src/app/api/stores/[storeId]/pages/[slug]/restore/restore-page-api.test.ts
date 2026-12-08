import { beforeEach, describe, expect, it } from 'vitest';
import { signToken } from '../../../../../../../lib/auth';
import { GET as history } from '../../../history/route';
import { GET as listPages } from '../../route';
import { GET as getPage, DELETE as deletePage } from '../route';
import { GET as listRuns } from '../../../../../runs/route';
import { POST as create } from '../../route';
import { POST as restore } from './route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: keyof typeof tokens | null,
  params: Record<string, string>,
  opts: { method?: string; body?: unknown; query?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request(`http://x/api/test${opts.query ?? ''}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const about = { storeId: 'store-a', slug: 'about' };
const rows = async () => (await call(listPages, 'a', { storeId: 'store-a' })).body.pages as { slug: string; status: string }[];

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
});

describe('POST /pages/:slug/restore', () => {
  it('brings back a deleted page that is still live, 201', async () => {
    expect((await call(deletePage, 'a', about, { method: 'DELETE' })).status).toBe(204);
    expect((await rows()).find((p) => p.slug === 'about')?.status).toBe('removed');
    expect((await call(getPage, 'a', about)).status).toBe(404);
    const r = await call(restore, 'a', about, { method: 'POST' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ source: 'restore', status: 'draft', slug: 'about', createdBy: 'user-a' });
    expect((await rows()).find((p) => p.slug === 'about')?.status).toBe('published');
    expect((await call(getPage, 'a', about)).status).toBe(200);
  });

  it('shows the restore in the history and in /api/runs', async () => {
    await call(deletePage, 'a', about, { method: 'DELETE' });
    const r = await call(restore, 'a', about, { method: 'POST' });
    const runs = (await call(history, 'a', { storeId: 'store-a' })).body.runs;
    expect(runs[0]).toMatchObject({ kind: 'restore_revision', status: 'done', by: 'user-a', startedAt: r.body.createdAt });
    const all = (await call(listRuns, 'a', {})).body.runs as { kind: string }[];
    expect(all.filter((x) => x.kind === 'restore_revision')).toHaveLength(1);
  });

  it('creating over a deleted page starts a new page and it is no longer restorable', async () => {
    await call(deletePage, 'a', about, { method: 'DELETE' });
    expect((await call(create, 'a', { storeId: 'store-a' }, { method: 'POST', body: { slug: 'about', title: 'x' } })).status).toBe(201);
    expect((await call(restore, 'a', about, { method: 'POST' })).status).toBe(404);
  });

  it('is 404 for a page that is not deleted or unknown, 403 for another tenant, 401 without a token', async () => {
    expect((await call(restore, 'a', about, { method: 'POST' })).status).toBe(404);
    expect((await call(restore, 'a', { ...about, slug: 'nope' }, { method: 'POST' })).status).toBe(404);
    expect((await call(restore, 'a', { ...about, slug: '__proto__' }, { method: 'POST' })).status).toBe(404);
    await call(deletePage, 'a', about, { method: 'DELETE' });
    expect((await call(restore, 'b', about, { method: 'POST' })).status).toBe(403);
    expect((await call(restore, null, about, { method: 'POST' })).status).toBe(401);
    expect((await call(restore, 'a', about, { method: 'POST', query: '?locale=x' })).status).toBe(400);
  });
});
