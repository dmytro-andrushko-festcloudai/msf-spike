import { isLocaleLikeSlug } from '@msf/block-schema';
import { PAGE_TEMPLATES } from '@msf/data';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { POST as generate } from '../agent/generate/route';
import { setAgentModelForTests } from '../../../lib/agent';
import { POST as createPage } from './[storeId]/pages/route';
import { DELETE as deletePage, GET as getPage, PATCH as renamePage, PUT as putPage } from './[storeId]/pages/[slug]/route';
import { POST as duplicate } from './[storeId]/pages/[slug]/duplicate/route';
import { GET as getPublished } from './[storeId]/pages/[slug]/published/route';
import { POST as restorePage } from './[storeId]/pages/[slug]/restore/route';
import { GET as listRevisions } from './[storeId]/pages/[slug]/revisions/route';
import { GET as getRevision } from './[storeId]/pages/[slug]/revisions/[revisionId]/route';
import { POST as restoreRevision } from './[storeId]/pages/[slug]/revisions/[revisionId]/restore/route';
import { POST as publish } from './[storeId]/publish/route';

const token = signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

type Handler = (req: Request, ctx: never) => Promise<Response>;

async function call(handler: Handler, params: Record<string, string>, opts: { method?: string; body?: unknown; query?: string } = {}) {
  const req = new Request(`http://x/api/test${opts.query ?? ''}`, {
    method: opts.method ?? 'GET',
    headers: { authorization: `Bearer ${await token}` },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const store = { storeId: 'store-a' };
const home = { ...store, slug: 'home' };
const pageBody = { data: { content: [], root: { props: { title: 'Changed' } } } };

async function snapshot() {
  const d = getData();
  const pages = await d.pages.list('tenant-a', 'store-a');
  return {
    pages,
    drafts: await Promise.all(pages.filter((p) => p.status !== 'removed').map((p) => d.pages.getDraft('tenant-a', 'store-a', p.slug, p.locale))),
    revisions: await d.pages.listRevisions('tenant-a', 'store-a', 'home', 'uk'),
    publishes: (await d.publish.list('tenant-a', 'store-a')).map((v) => v.id),
    locales: await d.locales.list('tenant-a', 'store-a'),
  };
}

const hostile = [
  ['a language the site does not have', 'xx'],
  ['a language of the list that the site does not have', 'pl'],
  ['an inherited key', '__proto__'],
  ['a path', '../uk'],
  ['a very long value', 'x'.repeat(5000)],
] as const;

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  setAgentModelForTests(undefined);
  vi.mocked(revalidateTag).mockClear();
});

describe('?locale= on the page routes', () => {
  it.each(hostile)('answers 400 or 404 and changes nothing for %s', async (_name, locale) => {
    const query = `?locale=${encodeURIComponent(locale)}`;
    const revisionId = (await getData().pages.listRevisions('tenant-a', 'store-a', 'home', 'uk'))[0]!.id;
    const before = await snapshot();
    const requests: [string, Handler, Record<string, string>, { method?: string; body?: unknown }][] = [
      ['read', getPage, home, {}],
      ['save', putPage, home, { method: 'PUT', body: pageBody }],
      ['rename', renamePage, { ...store, slug: 'about' }, { method: 'PATCH', body: { title: 'Renamed' } }],
      ['delete', deletePage, { ...store, slug: 'about' }, { method: 'DELETE' }],
      ['duplicate', duplicate, { ...store, slug: 'about' }, { method: 'POST' }],
      ['restore a deleted page', restorePage, { ...store, slug: 'about' }, { method: 'POST' }],
      ['list revisions', listRevisions, home, {}],
      ['read a revision', getRevision, { ...home, revisionId }, {}],
      ['restore a revision', restoreRevision, { ...home, revisionId }, { method: 'POST', body: {} }],
      ['read the published page', getPublished, home, {}],
    ];
    for (const [name, handler, params, opts] of requests) {
      const r = await call(handler, params, { ...opts, query });
      expect([400, 404], `${name}: ${r.status}`).toContain(r.status);
      expect(r.body.error).toBeTypeOf('string');
    }
    const created = await call(createPage, store, { method: 'POST', body: { slug: 'fresh', title: 'Fresh', locale } });
    expect([400, 404]).toContain(created.status);
    expect(await snapshot()).toEqual(before);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('answers the same for the page of the language the site has, so the rule is the site, not the route', async () => {
    expect((await call(getPage, home, { query: '?locale=uk' })).status).toBe(200);
  });
});

describe('publishing a selection in a hostile language', () => {
  it.each(hostile)('answers 400 or 404 and publishes nothing for %s', async (_name, locale) => {
    const before = await snapshot();
    const r = await call(publish, store, { method: 'POST', body: { pages: [{ slug: 'home', locale }] } });
    expect([400, 404]).toContain(r.status);
    expect(r.body.error).toBeTypeOf('string');
    expect(await snapshot()).toEqual(before);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe('a page address that reads as a language', () => {
  const codes = ['en', 'pl', 'uk', 'pt-br'];

  it('never comes out of a duplicate, however often the page is duplicated', async () => {
    const slugs = ['about'];
    for (let i = 0; i < 4; i++) {
      const r = await call(duplicate, { ...store, slug: slugs.at(-1)! }, { method: 'POST' });
      expect(r.status).toBe(201);
      slugs.push(r.body.slug);
    }
    for (const slug of slugs.slice(1)) expect(slug).toMatch(/-copy(-\d+)?$/);
    for (const slug of slugs) expect(codes).not.toContain(slug);
  });

  it('is refused when a page is made from any template, with or without a title', async () => {
    const before = await snapshot();
    for (const t of PAGE_TEMPLATES) {
      for (const slug of codes) {
        const r = await call(createPage, store, { method: 'POST', body: { slug, templateId: t.id } });
        expect(r.status, `${t.id}/${slug}`).toBe(400);
        expect(r.body.error).toBe('This address is reserved for a language');
      }
    }
    expect(await snapshot()).toEqual(before);
  });

  it('is not the address of any template page', () => {
    for (const t of PAGE_TEMPLATES) expect(isLocaleLikeSlug(t.slug ?? 'x-page')).toBe(false);
  });
});

describe('POST /api/agent/generate with a language the site does not have', () => {
  it.each(hostile)('answers 400 or 404 before any model call for %s, and changes nothing', async (_name, locale) => {
    let calls = 0;
    setAgentModelForTests({ generate: async () => (calls++, { content: [], root: { props: {} } }) });
    const before = await snapshot();
    const req = new Request('http://x/api/agent/generate', {
      method: 'POST',
      headers: { authorization: `Bearer ${await token}` },
      body: JSON.stringify({ storeId: 'store-a', slug: 'home', prompt: 'landing', locale }),
    });
    const res = await generate(req);
    expect([400, 404]).toContain(res.status);
    expect(calls).toBe(0);
    expect(await snapshot()).toEqual(before);
    setAgentModelForTests(undefined);
  });
});
