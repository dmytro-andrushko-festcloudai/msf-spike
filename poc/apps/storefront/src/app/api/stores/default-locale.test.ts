import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { signToken } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { GET as listPages, POST as createPage } from './[storeId]/pages/route';
import { GET as getPage } from './[storeId]/pages/[slug]/route';
import { GET as getPublishedPage } from './[storeId]/pages/[slug]/published/route';

const token = signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

async function call(handler: (req: Request, ctx: never) => Promise<Response>, params: Record<string, string>, opts: { query?: string; body?: object } = {}) {
  const req = new Request(`http://x/api/test${opts.query ?? ''}`, {
    method: opts.body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${await token}` },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function makeEnglishDefault() {
  const d = getData();
  await d.locales.add('tenant-a', 'store-a', { locale: 'en', copyFrom: true });
  await d.publish.create('tenant-a', 'store-a', 'user-a');
  await d.locales.setDefault('tenant-a', 'store-a', 'en');
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('the language of a page route without ?locale', () => {
  it('is the default language of the site, not a fixed one', async () => {
    await makeEnglishDefault();
    const rows = (await getData().pages.list('tenant-a', 'store-a')).filter((p) => p.slug === 'about');
    expect(rows.map((p) => p.locale).sort()).toEqual(['en', 'uk']);
    const about = await call(getPage, { storeId: 'store-a', slug: 'about' });
    expect(about.status).toBe(200);
    const draft = await getData().pages.getDraft('tenant-a', 'store-a', 'about', 'en');
    expect(about.body.id).toBe(draft.id);
    expect((await call(getPublishedPage, { storeId: 'store-a', slug: 'about' })).status).toBe(200);
  });

  it('creates a page in the default language of the site', async () => {
    await makeEnglishDefault();
    const made = await call(createPage, { storeId: 'store-a' }, { body: { slug: 'faq', title: 'FAQ' } });
    expect(made.status).toBe(201);
    const rows = (await call(listPages, { storeId: 'store-a' })).body.pages as { slug: string; locale: string }[];
    expect(rows.filter((p) => p.slug === 'faq').map((p) => p.locale)).toEqual(['en']);
  });

  it('still asks for a language the site has when ?locale is given', async () => {
    await makeEnglishDefault();
    expect((await call(getPage, { storeId: 'store-a', slug: 'about' }, { query: '?locale=uk' })).status).toBe(200);
    expect((await call(getPage, { storeId: 'store-a', slug: 'about' }, { query: '?locale=pl' })).status).toBe(400);
  });
});
