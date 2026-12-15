import { beforeEach, describe, expect, it } from 'vitest';
import { signToken } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { GET as history } from '../../../history/route';
import { GET as listPages } from '../../route';
import { PUT as putPage } from '../route';
import { GET as listRuns } from '../../../../../runs/route';
import { GET as listRevisions } from './route';
import { GET as getRevision } from './[revisionId]/route';
import { POST as restore } from './[revisionId]/restore/route';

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

const home = { storeId: 'store-a', slug: 'home' };
const edited = { data: { content: [], root: { props: { title: 'New' } } } };
const post = (who: 'a' | 'b' | null, revisionId: string, body?: unknown, slug = 'home') =>
  call(restore, who, { ...home, slug, revisionId }, { method: 'POST', body });

type Summary = { id: string; number: number; isDraft: boolean; isLive: boolean; data?: unknown };
const revisions = async () => (await call(listRevisions, 'a', home)).body as Summary[];

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
});

describe('page revisions over the API', () => {
  it('lists revisions newest first without data, and gets one with data', async () => {
    await call(putPage, 'a', home, { method: 'PUT', body: edited });
    const list = await revisions();
    expect(list[0]).toMatchObject({ isDraft: true, isLive: false, source: 'editor', createdBy: 'user-a' });
    expect(list.filter((r) => r.isLive)).toHaveLength(1);
    expect(list.map((r) => r.number)).toEqual(list.map((_, i) => list.length - i));
    expect(list.every((r) => r.data === undefined)).toBe(true);

    const one = await call(getRevision, 'a', { ...home, revisionId: list[0]!.id });
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ id: list[0]!.id, data: { root: edited.data.root }, slug: 'home', locale: 'uk' });
  });

  it('reads another locale with ?locale=', async () => {
    await getData().locales.add('tenant-a', 'store-a', { locale: 'en' });
    await getData().pages.create('tenant-a', 'store-a', { slug: 'home', locale: 'en', title: 'Home' });
    const r = await call(listRevisions, 'a', home, { query: '?locale=en' });
    expect(r.body).toMatchObject([{ number: 1, isDraft: true, isLive: false }]);
    expect((await call(getRevision, 'a', { ...home, revisionId: r.body[0].id })).status).toBe(404);
    expect((await call(getRevision, 'a', { ...home, revisionId: r.body[0].id }, { query: '?locale=en' })).status).toBe(200);
    expect((await call(listRevisions, 'a', home, { query: '?locale=x' })).status).toBe(400);
  });

  it('restores the live revision as a new draft, 201, and the page is published again', async () => {
    const put = await call(putPage, 'a', home, { method: 'PUT', body: edited });
    const live = (await revisions()).find((r) => r.isLive)!;
    const r = await post('a', live.id, { basedOnId: put.body.id });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ number: put.body.number + 1, source: 'restore', basedOnId: live.id, createdBy: 'user-a' });
    const pages = (await call(listPages, 'a', { storeId: 'store-a' })).body.pages as { slug: string; status: string }[];
    expect(pages.find((p) => p.slug === 'home')?.status).toBe('published');
    expect((await revisions())[0]).toMatchObject({ id: r.body.id, isDraft: true, basedOnNumber: live.number });
  });

  it('accepts an empty body, and is 400 for a bad basedOnId', async () => {
    const [head] = await revisions();
    expect((await post('a', head!.id)).status).toBe(201);
    expect((await post('a', head!.id, { basedOnId: 1 })).status).toBe(400);
  });

  it('is 409 for a stale basedOnId and writes nothing', async () => {
    const [head] = await revisions();
    await call(putPage, 'a', home, { method: 'PUT', body: edited });
    const r = await post('a', head!.id, { basedOnId: head!.id });
    expect(r.status).toBe(409);
    expect((await revisions())[0]!.number).toBe(head!.number + 1);
  });

  it('is 404 for an unknown id or another page, 403 for another tenant, 401 without a token', async () => {
    const [head] = await revisions();
    expect((await post('a', 'nope')).status).toBe(404);
    expect((await post('a', head!.id, undefined, 'about')).status).toBe(404);
    expect((await call(getRevision, 'a', { storeId: 'store-a', slug: 'about', revisionId: head!.id })).status).toBe(404);
    const other = await getData().pages.getDraft('tenant-b', 'store-b1', 'home', 'uk');
    expect((await call(getRevision, 'a', { ...home, revisionId: other.id })).status).toBe(404);
    expect((await call(listRevisions, 'a', { ...home, slug: 'nope' })).status).toBe(404);

    expect((await post('b', head!.id)).status).toBe(403);
    expect((await call(listRevisions, 'b', home)).status).toBe(403);
    expect((await call(getRevision, 'b', { ...home, revisionId: head!.id })).status).toBe(403);

    expect((await post(null, head!.id)).status).toBe(401);
    expect((await call(listRevisions, null, home)).status).toBe(401);
    expect((await call(getRevision, null, { ...home, revisionId: head!.id })).status).toBe(401);
    expect((await revisions())[0]!.id).toBe(head!.id);
  });

  it('shows the restore in the store history and in /api/runs', async () => {
    const [head] = await revisions();
    const r = await post('a', head!.id);
    const runs = (await call(history, 'a', { storeId: 'store-a' })).body.runs;
    expect(runs[0]).toMatchObject({
      kind: 'restore_revision',
      status: 'done',
      by: 'user-a',
      startedAt: r.body.createdAt,
      revisionNumber: { from: head!.number, to: r.body.number },
      version: null,
      live: false,
      steps: [{ name: 'restore_revision', status: 'done' }],
    });
    const all = (await call(listRuns, 'a', {})).body.runs as { kind: string }[];
    expect(all.filter((x) => x.kind === 'restore_revision')).toMatchObject([
      { storeId: 'store-a', jobId: null, revisionNumber: { from: head!.number, to: r.body.number } },
    ]);
  });
});
