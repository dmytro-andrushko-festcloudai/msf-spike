import { existsSync } from 'node:fs';
import path from 'node:path';
import { MAX_PAGE_BYTES } from '@msf/block-schema';
import { ValidationError } from '@msf/data';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { GET as listStores } from './route';
import { GET as listPages, POST as createPage } from './[storeId]/pages/route';
import { DELETE as deletePage, GET as getPage, PUT as putPage } from './[storeId]/pages/[slug]/route';
import { POST as publish } from './[storeId]/publish/route';
import { POST as rollback } from './[storeId]/publish/[versionId]/rollback/route';
import { GET as listTemplates, POST as createTemplate } from '../templates/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
  platform: signToken({ sub: 'admin-platform', tenantId: 'platform', role: 'platform' }),
};

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: keyof typeof tokens | null,
  params: Record<string, string> = {},
  opts: { method?: string; body?: string; query?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request(`http://x/api/test${opts.query ?? ''}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body,
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, cache: res.headers.get('cache-control'), body: text ? JSON.parse(text) : null };
}

const page = (title: string) => JSON.stringify({ data: { content: [], root: { props: { title } } } });
const home = (store: string) => ({ storeId: store, slug: 'home' });

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  vi.mocked(revalidateTag).mockClear();
});

describe('auth and tenant scope', () => {
  it('rejects requests without a token with 401', async () => {
    expect((await call(listStores, null)).status).toBe(401);
    expect((await call(putPage, null, home('store-a'), { method: 'PUT', body: page('x') })).status).toBe(401);
    expect((await call(listTemplates, null)).status).toBe(401);
  });

  it('lists only the token tenant stores, with no-store', async () => {
    const r = await call(listStores, 'b');
    expect(r.cache).toBe('no-store');
    expect(r.body.stores.map((s: { id: string }) => s.id).sort()).toEqual(['site-b4', 'store-b1', 'store-b2', 'store-b3']);
  });

  it('PUT as tenant-a to store-b1 returns 403 and writes nothing', async () => {
    const before = (await call(getPage, 'b', home('store-b1'))).body.id;
    const r = await call(putPage, 'a', home('store-b1'), { method: 'PUT', body: page('hacked') });
    expect(r.status).toBe(403);
    expect((await call(getPage, 'b', home('store-b1'))).body.id).toBe(before);
  });

  it('ignores a tenantId in the body', async () => {
    const body = JSON.stringify({ tenantId: 'tenant-b', ...JSON.parse(page('x')) });
    expect((await call(putPage, 'a', home('store-b1'), { method: 'PUT', body })).status).toBe(403);
  });

  it('returns 404 for an unknown store', async () => {
    expect((await call(getPage, 'a', home('nope'))).status).toBe(404);
  });

  it('a platform token can edit tpl-fashion, a tenant token gets 403', async () => {
    expect((await call(putPage, 'platform', home('tpl-fashion'), { method: 'PUT', body: page('T') })).status).toBe(200);
    expect((await call(putPage, 'a', home('tpl-fashion'), { method: 'PUT', body: page('T') })).status).toBe(403);
  });
});

describe('PUT draft validation', () => {
  it('returns 400 with issues[0].path for an unknown block', async () => {
    const body = JSON.stringify({ data: { content: [{ type: 'Nope', props: { id: 'n1' } }], root: { props: {} } } });
    const r = await call(putPage, 'a', home('store-a'), { method: 'PUT', body });
    expect(r.status).toBe(400);
    expect(typeof r.body.issues[0].path).toBe('string');
  });

  it('returns 400 for a body over MAX_PAGE_BYTES', async () => {
    const body = JSON.stringify({ data: { content: [], root: { props: { title: 'x'.repeat(MAX_PAGE_BYTES + 2000) } } } });
    expect((await call(putPage, 'a', home('store-a'), { method: 'PUT', body })).status).toBe(400);
  });

  it('returns 400 for invalid JSON and non-object bodies', async () => {
    for (const body of ['{nope', 'null', '[]', '"s"', '5']) {
      expect((await call(putPage, 'a', home('store-a'), { method: 'PUT', body })).status).toBe(400);
    }
  });

  it('returns 400 for a missing data field and an unknown source', async () => {
    expect((await call(putPage, 'a', home('store-a'), { method: 'PUT', body: '{}' })).status).toBe(400);
    const body = JSON.stringify({ ...JSON.parse(page('x')), source: 'hacker' });
    expect((await call(putPage, 'a', home('store-a'), { method: 'PUT', body })).status).toBe(400);
  });

  it('accepts a valid source and rejects a malformed locale', async () => {
    const body = JSON.stringify({ ...JSON.parse(page('x')), source: 'agent_generated' });
    expect((await call(putPage, 'a', home('store-a'), { method: 'PUT', body })).body.source).toBe('agent_generated');
    expect((await call(getPage, 'a', home('store-a'), { query: '?locale=../x' })).status).toBe(400);
  });

  it('returns an error status, not a crash, for a hostile slug', async () => {
    expect((await call(getPage, 'a', { storeId: 'store-a', slug: '../x' })).status).toBe(404);
  });
});

describe('publish and rollback', () => {
  it('publish then getPublished shows the new title and revalidates the store tag', async () => {
    await call(putPage, 'a', home('store-a'), { method: 'PUT', body: page('Fresh title') });
    const r = await call(publish, 'a', { storeId: 'store-a' }, { method: 'POST' });
    expect(r.status).toBe(200);
    const pub = await getData().pages.getPublished('store-a', 'home', 'uk');
    expect(pub?.data.root.props.title).toBe('Fresh title');
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
  });

  it('publish by another tenant returns 403 and does not revalidate', async () => {
    expect((await call(publish, 'a', { storeId: 'store-b1' }, { method: 'POST' })).status).toBe(403);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('publish with an invalid draft returns 400, no new version, no revalidation', async () => {
    vi.spyOn(getData().publish, 'create').mockRejectedValueOnce(
      new ValidationError('invalid', [{ path: 'content.0', message: 'bad' }]),
    );
    const r = await call(publish, 'a', { storeId: 'store-a' }, { method: 'POST' });
    expect(r.status).toBe(400);
    expect(r.body.issues).toHaveLength(1);
    expect(revalidateTag).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('rollback restores the earlier version, revalidates, and leaves store-b1 untouched', async () => {
    await call(publish, 'b', { storeId: 'store-b1' }, { method: 'POST' });
    const b1Before = (await getData().pages.getPublished('store-b1', 'home', 'uk'))?.versionId;
    const v1 = (await call(publish, 'a', { storeId: 'store-a' }, { method: 'POST' })).body.id;
    await call(putPage, 'a', home('store-a'), { method: 'PUT', body: page('Second') });
    await call(publish, 'a', { storeId: 'store-a' }, { method: 'POST' });
    vi.mocked(revalidateTag).mockClear();
    const r = await call(rollback, 'a', { storeId: 'store-a', versionId: v1 }, { method: 'POST' });
    expect(r.status).toBe(200);
    expect((await getData().pages.getPublished('store-a', 'home', 'uk'))?.versionId).toBe(v1);
    expect((await getData().pages.getPublished('store-b1', 'home', 'uk'))?.versionId).toBe(b1Before);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
  });

  it('rollback of an unknown version returns 404 without revalidation', async () => {
    const r = await call(rollback, 'a', { storeId: 'store-a', versionId: 'nope' }, { method: 'POST' });
    expect(r.status).toBe(404);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe('pages create and delete', () => {
  it('POST new-page returns 201 and the page is editable', async () => {
    const r = await call(createPage, 'a', { storeId: 'store-a' }, { method: 'POST', body: JSON.stringify({ slug: 'new-page', title: 'N' }) });
    expect(r.status).toBe(201);
    expect((await call(putPage, 'a', { storeId: 'store-a', slug: 'new-page' }, { method: 'PUT', body: page('N2') })).status).toBe(200);
    expect((await call(listPages, 'a', { storeId: 'store-a' })).body.pages.some((p: { slug: string }) => p.slug === 'new-page')).toBe(true);
  });

  it('rejects a malformed locale on create and stores nothing', async () => {
    const before = (await call(listPages, 'a', { storeId: 'store-a' })).body.pages;
    for (const locale of ['../x', 'UK', 'a:b']) {
      const body = JSON.stringify({ slug: 'loc-page', title: 'N', locale });
      expect((await call(createPage, 'a', { storeId: 'store-a' }, { method: 'POST', body })).status).toBe(400);
    }
    expect((await call(listPages, 'a', { storeId: 'store-a' })).body.pages).toEqual(before);
  });

  it('rejects bad slugs with 400 and duplicates with 409', async () => {
    for (const slug of ['../x', 'Up', 'a b', '', 'api']) {
      const r = await call(createPage, 'a', { storeId: 'store-a' }, { method: 'POST', body: JSON.stringify({ slug, title: 'N' }) });
      expect(r.status).toBe(400);
    }
    const dup = await call(createPage, 'a', { storeId: 'store-a' }, { method: 'POST', body: JSON.stringify({ slug: 'home', title: 'N' }) });
    expect(dup.status).toBe(409);
  });

  it('DELETE home returns 400, another tenant gets 403, a normal page returns 204', async () => {
    expect((await call(deletePage, 'a', home('store-a'), { method: 'DELETE' })).status).toBe(400);
    await call(createPage, 'a', { storeId: 'store-a' }, { method: 'POST', body: JSON.stringify({ slug: 'tmp', title: 'N' }) });
    expect((await call(deletePage, 'b', { storeId: 'store-a', slug: 'tmp' }, { method: 'DELETE' })).status).toBe(403);
    expect((await call(deletePage, 'a', { storeId: 'store-a', slug: 'tmp' }, { method: 'DELETE' })).status).toBe(204);
  });
});

describe('stores and templates', () => {
  it('GET /api/templates returns only id, name, serveType, supportsShop, previewUrl, description, pictureUrl', async () => {
    const r = await call(listTemplates, 'a');
    expect(r.status).toBe(200);
    expect(r.body.length).toBeGreaterThan(0);
    for (const t of r.body) expect(Object.keys(t).sort()).toEqual(['description', 'id', 'name', 'pictureUrl', 'previewUrl', 'serveType', 'supportsShop']);
    const serveTypes = Object.fromEntries(r.body.map((t: { id: string; serveType: string }) => [t.id, t.serveType]));
    expect(serveTypes).toEqual({
      'tpl-fashion': 'dynamic',
      'tpl-grocery': 'dynamic',
      'tpl-business': 'static',
      'tpl-landing': 'static',
      'tpl-empty': 'static',
      'tpl-blog': 'dynamic',
      'tpl-event': 'dynamic',
    });
  });

  it('every listed template has a description and a picture file of its own', async () => {
    const r = await call(listTemplates, 'a');
    const urls = new Set<string>();
    for (const t of r.body as { id: string; description: string; pictureUrl: string }[]) {
      expect(t.description, t.id).toMatch(/[\u0400-\u04FF]/);
      expect(t.pictureUrl, t.id).toMatch(/^\/template-previews\/[a-z]+\.svg$/);
      expect(existsSync(path.resolve(__dirname, '../../../../public', t.pictureUrl.slice(1))), t.id).toBe(true);
      urls.add(t.pictureUrl);
    }
    expect(urls.size).toBe(r.body.length);
  });

  it('a template saved by a tenant has an empty description and no picture', async () => {
    await call(createTemplate, 'platform', {}, { method: 'POST', body: JSON.stringify({ name: 'Mine' }) });
    const mine = (await call(listTemplates, 'a')).body.find((t: { name: string }) => t.name === 'Mine');
    expect(mine).toMatchObject({ description: '', pictureUrl: '' });
  });

  it('POST /api/templates is 403 for a tenant; platform with fromStoreId gets 201 and it is listed', async () => {
    const body = JSON.stringify({ name: 'From A', fromStoreId: 'store-a' });
    expect((await call(createTemplate, 'a', {}, { method: 'POST', body })).status).toBe(403);
    const r = await call(createTemplate, 'platform', {}, { method: 'POST', body });
    expect(r.status).toBe(201);
    const ids = (await call(listTemplates, 'a')).body.map((t: { id: string }) => t.id);
    expect(ids).toContain(r.body.id);
  });

  it('POST /api/templates without fromStoreId creates a blank template', async () => {
    const r = await call(createTemplate, 'platform', {}, { method: 'POST', body: JSON.stringify({ name: 'Blank' }) });
    expect(r.status).toBe(201);
  });
});

describe('error mapping', () => {
  it('turns unexpected errors into a generic 500', async () => {
    vi.spyOn(getData().stores, 'list').mockRejectedValueOnce(new Error('secret db path /etc/x'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await call(listStores, 'a');
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('secret');
    vi.restoreAllMocks();
  });
});
