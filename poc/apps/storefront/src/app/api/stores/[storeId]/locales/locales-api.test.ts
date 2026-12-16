import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { GET, POST } from './route';
import { DELETE, PATCH } from './[locale]/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(handler: (req: Request, ctx: never) => Promise<Response>, who: keyof typeof tokens | null, params: Record<string, string>, opts: { method?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const body = opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
  const res = await handler(new Request('http://x/api/test', { method: opts.method ?? 'GET', headers, body }), { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const store = { storeId: 'store-a' };
const list = (who: 'a' | 'b' | null = 'a', storeId = 'store-a') => call(GET, who, { storeId });
const add = (who: 'a' | 'b' | null, body: unknown, storeId = 'store-a') => call(POST, who, { storeId }, { method: 'POST', body });
const makeDefault = (who: 'a' | 'b' | null, locale: string, body: unknown = { default: true }, storeId = 'store-a') =>
  call(PATCH, who, { storeId, locale }, { method: 'PATCH', body });
const remove = (who: 'a' | 'b' | null, locale: string, body?: unknown, storeId = 'store-a') => call(DELETE, who, { storeId, locale }, { method: 'DELETE', body });
const codes = (res: { body: { locales: { locale: string }[] } }) => res.body.locales.map((l) => l.locale);
const purged = () => vi.mocked(revalidateTag).mock.calls;

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  vi.mocked(revalidateTag).mockClear();
});

describe('GET /api/stores/:id/locales', () => {
  it('lists the languages by name with the default one, the counts of pages and published pages, and the ones that can still be added', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.locales).toHaveLength(1);
    expect(res.body.locales[0]).toMatchObject({ locale: 'uk', name: 'Українська', isDefault: true }); // uk-input
    expect(res.body.locales[0].pages).toBeGreaterThan(0);
    expect(res.body.locales[0].published).toBeGreaterThanOrEqual(0);
    expect(res.body.available).toEqual([
      { locale: 'en', name: 'English' },
      { locale: 'pl', name: 'Polski' },
    ]);
    expect(res.body.maxLocales).toBe(5);
  });

  it('explains in plain words what changing the default language and deleting one do, and offers neither for the default language', async () => {
    await add('a', { locale: 'en', copyFrom: true });
    const { locales } = (await list()).body;
    const uk = locales.find((l: { locale: string }) => l.locale === 'uk');
    const en = locales.find((l: { locale: string }) => l.locale === 'en');
    expect(uk.deleteWarning).toBeNull();
    expect(uk.defaultWarning).toBeNull();
    expect(en.defaultWarning).toBe('Addresses without a language prefix will show English');
    const own = (await getData().pages.list('tenant-a', 'store-a')).filter((p) => p.locale === 'en' && !['cart', 'checkout', 'order', 'product', 'products', '404'].includes(p.slug)).length;
    expect(own).toBeGreaterThan(0);
    expect(en.deleteWarning).toBe(
      `This deletes ${own} pages in English and its standard pages, removes English from earlier published versions so a rollback cannot bring it back, and cannot be undone`,
    );
  });

  it('is for the owner only: another tenant is refused, and so is a visitor without a token', async () => {
    expect((await list('b')).status).toBe(403);
    expect((await list(null)).status).toBe(401);
    expect((await list('a', 'no-such-store')).status).toBeGreaterThanOrEqual(403);
  });

  it('suggests nothing for a header that already has the switcher, as the ready header has', async () => {
    const added = await add('a', { locale: 'en', copyFrom: true });
    expect(added.body.suggestion).toBeNull();
  });

  it('suggests the language switcher for a header of the old kind once the site has a second language, until one is there', async () => {
    const d = getData();
    await add('a', { locale: 'en', copyFrom: true });
    const oldHeader = (content: { props: { id: string } }[]) =>
      content.map((n) => (n.props.id === 'site-header' ? { type: 'Stack', props: { id: 'site-header', as: 'header', direction: 'row', children: [{ type: 'Link', props: { id: 'logo', text: 'Shop', href: '/' } }] } } : n));
    for (const locale of ['uk', 'en']) {
      const draft = await d.pages.getDraft('tenant-a', 'store-a', 'home', locale);
      await d.pages.saveDraft('tenant-a', 'store-a', 'home', locale, { ...draft.data, content: oldHeader(draft.data.content as never) as never }, 'editor', 'user-a');
    }
    const suggestion = (await list()).body.suggestion;
    expect(suggestion).toMatchObject({ block: 'LanguageSwitcher', where: 'header' });
    expect(suggestion.message).toBe('Add a language switcher to the header so visitors can change language.');
    for (const locale of ['uk', 'en']) {
      const draft = await d.pages.getDraft('tenant-a', 'store-a', 'home', locale);
      const content = draft.data.content.map((n: { props: { id: string; children?: unknown[] } }) =>
        n.props.id === 'site-header' ? { ...n, props: { ...n.props, children: [...(n.props.children ?? []), { type: 'LanguageSwitcher', props: { id: 'lang' } }] } } : n,
      );
      await d.pages.saveDraft('tenant-a', 'store-a', 'home', locale, { ...draft.data, content }, 'editor', 'user-a');
    }
    expect((await list()).body.suggestion).toBeNull();
  });
});

describe('POST /api/stores/:id/locales', () => {
  it('adds a language and answers with the new list, without copying pages unless asked', async () => {
    const res = await add('a', { locale: 'pl' });
    expect(res.status).toBe(201);
    expect(codes(res)).toEqual(['uk', 'pl']);
    expect(res.body.locales[1]).toMatchObject({ name: 'Polski', isDefault: false, published: 0 });
    expect(res.body.available).toEqual([{ locale: 'en', name: 'English' }]);
  });

  it('copies the pages of the default language as independent pages with copyFrom', async () => {
    const before = (await list()).body.locales[0].pages;
    const res = await add('a', { locale: 'en', copyFrom: true });
    expect(res.body.locales[1].pages).toBe(before);
    expect(res.body.locales[1].published).toBe(0);
  });

  it('purges the cache of the site, as a publish does, and not when nothing changed', async () => {
    await add('a', { locale: 'en' });
    expect(purged()).toEqual([['store:store-a', { expire: 0 }]]);
    vi.mocked(revalidateTag).mockClear();
    expect((await add('a', { locale: 'en' })).status).toBe(400);
    expect((await add('a', { locale: 'xx' })).status).toBe(400);
    expect(purged()).toEqual([]);
  });

  it('takes only a language of the closed list, and says so in plain words', async () => {
    for (const locale of ['xx', 'EN', 'en-US', '__proto__', 'constructor', '../', 'a'.repeat(5000), '', 5, null, ['en'], { toString: 'en' }]) {
      const res = await add('a', { locale });
      expect(res.status, JSON.stringify(locale)?.slice(0, 20)).toBe(400);
      expect(res.body.error).toBe('This language is not supported');
    }
    expect(codes(await list())).toEqual(['uk']);
  });

  it('refuses a copyFrom that is not a plain true or false and a body that is not an object', async () => {
    expect((await add('a', { locale: 'en', copyFrom: 'yes' })).status).toBe(400);
    expect((await add('a', '[]')).status).toBe(400);
    expect((await add('a', 'not json')).status).toBe(400);
    expect((await add('a', undefined)).status).toBe(400);
    expect(codes(await list())).toEqual(['uk']);
  });

  it('is for the owner only, and a swapped site or tenant changes nothing', async () => {
    expect((await add('b', { locale: 'en' })).status).toBe(403);
    expect((await add(null, { locale: 'en' })).status).toBe(401);
    expect((await add('b', { locale: 'en' }, 'store-b')).status).toBeGreaterThanOrEqual(403);
    expect(codes(await list())).toEqual(['uk']);
    expect(purged()).toEqual([]);
  });

  it('does not copy pages of another site', async () => {
    const other = await getData().stores.create('tenant-b', { name: 'Other', subdomain: 'other-site', templateId: 'tpl-fashion' }, 'user-b');
    await getData().pages.create('tenant-b', other.id, { slug: 'secret-page', title: 'Secret', locale: 'uk' }, 'user-b');
    await add('a', { locale: 'en', copyFrom: true });
    const pages = await getData().pages.list('tenant-a', 'store-a');
    expect(pages.some((p) => p.slug === 'secret-page')).toBe(false);
  });
});

describe('PATCH /api/stores/:id/locales/:locale', () => {
  async function liveEnglish() {
    await add('a', { locale: 'en', copyFrom: true });
    await getData().publish.create('tenant-a', 'store-a', 'user-a');
    vi.mocked(revalidateTag).mockClear();
  }

  it('makes a language the default one, which comes first in the list, and purges the cache of the site', async () => {
    await liveEnglish();
    const res = await makeDefault('a', 'en');
    expect(res.status).toBe(200);
    expect(codes(res)).toEqual(['en', 'uk']);
    expect(res.body.locales[0].isDefault).toBe(true);
    expect(purged()).toEqual([['store:store-a', { expire: 0 }]]);
  });

  it('asks to publish the home page first in plain words, and changes nothing', async () => {
    await getData().publish.create('tenant-a', 'store-a', 'user-a');
    await add('a', { locale: 'en', copyFrom: true });
    vi.mocked(revalidateTag).mockClear();
    const res = await makeDefault('a', 'en');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Publish the home page in this language first');
    expect(codes(await list())).toEqual(['uk', 'en']);
    expect(purged()).toEqual([]);
  });

  it('takes a language the site has, and only an explicit default: true', async () => {
    await liveEnglish();
    expect((await makeDefault('a', 'pl')).status).toBe(400);
    expect((await makeDefault('a', 'xx')).status).toBe(400);
    expect((await makeDefault('a', '__proto__')).status).toBe(400);
    for (const body of [{}, { default: false }, { default: 'true' }, { locale: 'en' }, []]) {
      expect((await makeDefault('a', 'en', body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(codes(await list())).toEqual(['uk', 'en']);
    expect(purged()).toEqual([]);
  });

  it('is for the owner only', async () => {
    await liveEnglish();
    expect((await makeDefault('b', 'en')).status).toBe(403);
    expect((await makeDefault(null, 'en')).status).toBe(401);
    expect(codes(await list())).toEqual(['uk', 'en']);
    expect(purged()).toEqual([]);
  });
});

describe('DELETE /api/stores/:id/locales/:locale', () => {
  beforeEach(async () => {
    await add('a', { locale: 'en', copyFrom: true });
    await getData().publish.create('tenant-a', 'store-a', 'user-a');
    vi.mocked(revalidateTag).mockClear();
  });

  it('is refused without a confirmation, whatever else is sent', async () => {
    for (const body of [undefined, {}, { confirm: false }, { confirm: 'true' }, { confirm: 1 }, { confirm: [true] }]) {
      const res = await remove('a', 'en', body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error).toBe('Confirm that you want to delete this');
    }
    expect(codes(await list())).toEqual(['uk', 'en']);
    expect(purged()).toEqual([]);
  });

  it('removes the language with its pages once confirmed, and purges the cache of the site', async () => {
    const res = await remove('a', 'en', { confirm: true });
    expect(res.status).toBe(200);
    expect(codes(res)).toEqual(['uk']);
    expect(await getData().pages.getPublished('store-a', 'about', 'en')).toBeNull();
    expect(purged()).toEqual([['store:store-a', { expire: 0 }]]);
  });

  it('does not remove the default language, a language the site lacks or a code outside the list', async () => {
    const def = await remove('a', 'uk', { confirm: true });
    expect(def.status).toBe(400);
    expect(def.body.error).toBe('Make another language the default before removing this one');
    for (const locale of ['pl', 'xx', '__proto__', 'EN']) expect((await remove('a', locale, { confirm: true })).status, locale).toBe(400);
    expect(codes(await list())).toEqual(['uk', 'en']);
    expect(purged()).toEqual([]);
  });

  it('is for the owner only: another tenant cannot delete even with a confirmation', async () => {
    expect((await remove('b', 'en', { confirm: true })).status).toBe(403);
    expect((await remove(null, 'en', { confirm: true })).status).toBe(401);
    expect((await remove('b', 'en', { confirm: true }, 'store-b')).status).toBeGreaterThanOrEqual(403);
    expect(codes(await list())).toEqual(['uk', 'en']);
    expect(purged()).toEqual([]);
  });
});
