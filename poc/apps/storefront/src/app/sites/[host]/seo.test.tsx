import { beforeEach, describe, expect, it, vi } from 'vitest';

let incoming: Record<string, string> = {};
vi.mock('next/headers', () => ({ headers: async () => new Headers(incoming) }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
const memo = new Map<string, unknown>();
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => unknown, key: string[]) => async () => {
    const k = JSON.stringify(key);
    if (!memo.has(k)) memo.set(k, await fn());
    return memo.get(k);
  },
}));

import { getData } from '../../../lib/data';
import { GET as sitemap } from './sitemap.xml/route';
import { GET as robots } from './robots.txt/route';
import { generateMetadata } from './[[...slug]]/page';
import { generateMetadata as productsMetadata } from './products/page';
import { generateMetadata as cartMetadata } from './cart/page';
import { generateMetadata as productMetadata } from './products/[productId]/page';

const T = 'tenant-a';
const S = 'store-a';
const host = 'store-a.localhost';
const params = (slug?: string[]) => Promise.resolve({ host, slug }) as never;
const publish = (pages?: { slug: string; locale: string }[]) => getData().publish.create(T, S, 'user-a', pages ? { pages } : {});
const withLocale = (locale: string, copyFrom = true) => getData().locales.add(T, S, { locale, copyFrom });

async function fetchXml(path: string, headers: Record<string, string> = {}, forHost = host) {
  const res = await sitemap(new Request(`http://${forHost}${path}`, { headers: { host: forHost, ...headers } }), { params: Promise.resolve({ host: forHost }) });
  return { res, text: await res.text() };
}
const index = () => fetchXml('/sitemap.xml');
const list = (locale: string) => fetchXml(`/${locale}/sitemap.xml`, { 'x-site-locale': locale, 'x-site-sitemap': locale });
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(String(m[1])).pathname);

beforeEach(() => {
  process.env.PUBLIC_STOREFRONT_PORT = '3100';
  delete (globalThis as { __pocData?: unknown }).__pocData;
  incoming = {};
  memo.clear();
});

describe('sitemap of a site with several published languages', () => {
  it('is an index of the language sitemaps, the default one under its own prefix too', async () => {
    await withLocale('en');
    await publish();
    const { res, text } = await index();
    expect(res.headers.get('content-type')).toContain('application/xml');
    expect(text).toContain('<sitemapindex');
    expect(locs(text)).toEqual(['/uk/sitemap.xml', '/en/sitemap.xml']);
  });

  it('lists each language with its own addresses and nothing private or system', async () => {
    await withLocale('en');
    await publish();
    const en = locs((await list('en')).text);
    expect(en).toContain('/en');
    expect(en).toContain('/en/about');
    expect(en.every((p) => p === '/en' || p.startsWith('/en/'))).toBe(true);
    const uk = locs((await list('uk')).text);
    expect(uk).toContain('/');
    expect(uk).toContain('/about');
    expect(uk.some((p) => p.startsWith('/en'))).toBe(false);
    for (const path of [...en, ...uk]) expect(path).not.toMatch(/\/(cart|checkout|order|404)(\/|$)/);
  });

  it('has no sitemap for a language that has only system pages', async () => {
    await publish();
    await withLocale('en', false);
    await publish();
    expect((await list('en')).res.status).toBe(404);
    expect(locs((await index()).text).some((p) => p.startsWith('/en'))).toBe(false);
  });

  it('lists the shop pages of a language that published them', async () => {
    await withLocale('en');
    await publish();
    expect(locs((await list('en')).text)).toContain('/en/products');
  });

  it('leaves a language that is only a draft out of the index, its sitemap and the other sitemap', async () => {
    await publish();
    await withLocale('en');
    const { res, text } = await index();
    expect(text).toContain('<urlset');
    expect(locs(text).some((p) => p.startsWith('/en'))).toBe(false);
    expect((await list('en')).res.status).toBe(404);
    expect(locs((await list('uk')).text).some((p) => p.startsWith('/en'))).toBe(false);
    expect(res.status).toBe(200);
  });

  it('shows only the pages published in a partly published language', async () => {
    await withLocale('en');
    await publish([{ slug: 'about', locale: 'uk' }]);
    await publish([{ slug: 'about', locale: 'en' }]);
    const en = locs((await list('en')).text);
    expect(en).toEqual(['/en/about']);
  });

  it('answers 404 for a language the site does not have', async () => {
    await publish();
    expect((await list('pl')).res.status).toBe(404);
    expect((await fetchXml('/sitemap.xml', { 'x-site-sitemap': '__proto__' })).res.status).toBe(404);
  });
});

describe('sitemap of a site with one language', () => {
  it('stays a plain list of the pages, as before', async () => {
    await publish();
    const { text } = await index();
    expect(text).toContain('<urlset');
    expect(text).not.toContain('sitemapindex');
    expect(locs(text)).toContain('/about');
  });
});

describe('sitemap of a site whose default language is English', () => {
  it('works without any Ukrainian page', async () => {
    await withLocale('en');
    await publish();
    await getData().locales.setDefault(T, S, 'en');
    await publish();
    await getData().locales.remove(T, S, 'uk', true);
    await publish();
    const { text } = await index();
    expect(text).toContain('<urlset');
    expect(locs(text)).toContain('/about');
    expect(locs(text).some((p) => p.startsWith('/uk'))).toBe(false);
  });
});

describe('sitemap escaping', () => {
  it('escapes the origin taken from the request', async () => {
    await publish();
    const { text } = await fetchXml('/sitemap.xml', { 'x-forwarded-proto': 'https' });
    expect(text).toContain('<loc>https://store-a.localhost');
    const hostile = await sitemap(new Request(`http://${host}/sitemap.xml`, { headers: { host: 'a.test"><x', 'x-forwarded-proto': '"><x' } }), { params: Promise.resolve({ host }) });
    const body = await hostile.text();
    expect(body).not.toContain('<x');
    expect(body).toContain('http://store-a.localhost');
  });
});

describe('robots.txt', () => {
  const call = (headers: Record<string, string> = {}) => robots(new Request(`http://${host}/robots.txt`, { headers: { host, ...headers } }), { params: Promise.resolve({ host }) });

  it('points to the index', async () => {
    await withLocale('en');
    await publish();
    const text = await (await call()).text();
    expect(text).toContain('Sitemap: http://store-a.localhost:3100/sitemap.xml\n');
    expect(text.match(/Sitemap:/g)).toHaveLength(1);
  });

  it('keeps the cart, the checkout and orders out, in every language, without closing pages that merely start with those words', async () => {
    await withLocale('en');
    await withLocale('pl');
    const lines = (await (await call()).text()).split('\n');
    for (const path of ['/cart$', '/cart/', '/checkout$', '/checkout/', '/order$', '/order/', '/en/cart$', '/en/order/', '/pl/checkout/']) {
      expect(lines, path).toContain(`Disallow: ${path}`);
    }
    expect(lines).not.toContain('Disallow: /uk/cart$');
    expect(lines.filter((line) => /^Disallow: \/(cart|checkout|order)$/.test(line))).toEqual([]);
  });

  it('is one file: a language prefix is not another robots.txt', async () => {
    await withLocale('en');
    expect((await call({ 'x-site-locale': 'en' })).status).toBe(404);
    expect((await call({ 'x-site-locale': 'uk' })).status).toBe(200);
  });
});

describe('hreflang and canonical of a page', () => {
  const links = async (slug: string[] | undefined, locale: string) => {
    incoming = { 'x-site-locale': locale, host: 'store-a.localhost:3100' };
    return (await generateMetadata({ params: params(slug) })).alternates;
  };

  it('lists the published languages of the page and x-default, and points the canonical at itself', async () => {
    await withLocale('en');
    await publish();
    const en = await links(['about'], 'en');
    expect(en?.canonical).toBe('http://store-a.localhost:3100/en/about');
    expect(en?.languages).toEqual({
      uk: 'http://store-a.localhost:3100/about',
      en: 'http://store-a.localhost:3100/en/about',
      'x-default': 'http://store-a.localhost:3100/about',
    });
    const uk = await links(['about'], 'uk');
    expect(uk?.canonical).toBe('http://store-a.localhost:3100/about');
    expect(uk?.languages).toEqual(en?.languages);
  });

  it('treats the home page of every language as a pair', async () => {
    await withLocale('en');
    await publish();
    const home = await links(undefined, 'en');
    expect(home?.canonical).toBe('http://store-a.localhost:3100/en');
    expect(home?.languages).toMatchObject({ uk: 'http://store-a.localhost:3100/', en: 'http://store-a.localhost:3100/en' });
  });

  it('leaves out a language where this page is a draft or does not exist', async () => {
    await withLocale('en');
    await publish([{ slug: 'about', locale: 'uk' }]);
    const uk = await links(['about'], 'uk');
    expect(uk?.languages).toBeUndefined();
    expect(uk?.canonical).toBe('http://store-a.localhost:3100/about');
    await publish([{ slug: 'about', locale: 'en' }]);
    memo.clear();
    expect(Object.keys((await links(['about'], 'uk'))?.languages ?? {})).toEqual(['uk', 'en', 'x-default']);
  });

  it('has no language list on a site with one language', async () => {
    await publish();
    expect((await links(['about'], 'uk'))?.languages).toBeUndefined();
  });

  it('never takes the host of the canonical from anything but a valid host', async () => {
    await publish();
    incoming = { host: 'evil.test/"><x', 'x-site-locale': 'uk' };
    const { alternates } = await generateMetadata({ params: params(['about']) });
    expect(alternates?.canonical).toBe('http://store-a.localhost:3100/about');
  });

  it('is on the product list too, and not on private pages', async () => {
    await withLocale('en');
    await publish();
    incoming = { 'x-site-locale': 'en', host: 'store-a.localhost:3100' };
    const products = await productsMetadata({ params: Promise.resolve({ host }) });
    expect(products.alternates?.canonical).toBe('http://store-a.localhost:3100/en/products');
    expect(products.alternates?.languages).toMatchObject({ uk: 'http://store-a.localhost:3100/products' });
    expect((await cartMetadata({ params: Promise.resolve({ host }) })).alternates).toBeUndefined();
  });

  it('has one address for the home page: its own slug points to the root, in each language', async () => {
    await withLocale('en');
    await publish();
    const home = (await getData().pages.publishedHome(S))!;
    const viaSlug = await links([home], 'uk');
    const viaRoot = await links(undefined, 'uk');
    expect(viaSlug?.canonical).toBe('http://store-a.localhost:3100/');
    expect(viaSlug).toEqual(viaRoot);
    const en = await links([home], 'en');
    expect(en?.canonical).toBe('http://store-a.localhost:3100/en');
    expect(en?.languages).toMatchObject({ uk: 'http://store-a.localhost:3100/', en: 'http://store-a.localhost:3100/en' });
  });

  it('follows a publish and a rollback, as the real cache is purged by the store tag', async () => {
    const first = await publish();
    await withLocale('en');
    await publish();
    expect(Object.keys((await links(['about'], 'uk'))?.languages ?? {})).toEqual(['uk', 'en', 'x-default']);
    expect(await index().then((x) => locs(x.text))).toEqual(['/uk/sitemap.xml', '/en/sitemap.xml']);
    await getData().publish.rollback(T, S, first.id, 'user-a');
    memo.clear();
    expect((await links(['about'], 'uk'))?.languages).toBeUndefined();
    expect((await index()).text).toContain('<urlset');
    expect(locs((await index()).text).some((p) => p.startsWith('/en'))).toBe(false);
    expect((await list('en')).res.status).toBe(404);
  });

  it('names the product page in each language that serves it', async () => {
    await withLocale('en');
    await publish();
    incoming = { 'x-site-locale': 'en', host: 'store-a.localhost:3100' };
    const m = await productMetadata({ params: Promise.resolve({ host, productId: 'mr-1' }) });
    expect(m.alternates?.canonical).toBe('http://store-a.localhost:3100/en/products/mr-1');
    expect(m.alternates?.languages).toEqual({
      uk: 'http://store-a.localhost:3100/products/mr-1',
      en: 'http://store-a.localhost:3100/en/products/mr-1',
      'x-default': 'http://store-a.localhost:3100/products/mr-1',
    });
  });
});

describe('shop pages in the sitemap and in hreflang', () => {
  const shopAlternates = async (locale: string) => {
    incoming = { 'x-site-locale': locale, host: 'store-a.localhost:3100' };
    return (await productsMetadata({ params: Promise.resolve({ host }) })).alternates;
  };

  it('are listed in the default language even before it published its own, and so is the x-default', async () => {
    await publish();
    expect(locs((await index()).text)).toContain('/products');
    expect((await shopAlternates('uk'))?.canonical).toBe('http://store-a.localhost:3100/products');
  });

  it('are named by neither for a language that has only system pages', async () => {
    await publish();
    await withLocale('en', false);
    await publish();
    expect(locs((await index()).text).some((p) => p.startsWith('/en'))).toBe(false);
    expect((await shopAlternates('uk'))?.languages).toBeUndefined();
  });

  it('are named by both for a language that publishes a page, with its own shop page or the stand-in', async () => {
    await withLocale('en');
    await publish();
    expect(locs((await list('en')).text)).toContain('/en/products');
    expect(Object.keys((await shopAlternates('uk'))?.languages ?? {})).toEqual(['uk', 'en', 'x-default']);
  });
});

describe('a port named by the request', () => {
  const forged = { host: 'store-a.localhost:9999', 'x-forwarded-host': 'evil.test:9999' };

  it.each([[undefined], ['3100']])('never reaches the canonical, hreflang, sitemap or robots (configured port %s)', async (configured) => {
    if (configured) process.env.PUBLIC_STOREFRONT_PORT = configured;
    else delete process.env.PUBLIC_STOREFRONT_PORT;
    const expected = `http://store-a.localhost${configured ? `:${configured}` : ''}`;
    await withLocale('en');
    await publish();
    incoming = { ...forged, 'x-site-locale': 'en' };
    const { alternates } = await generateMetadata({ params: params(['about']) });
    expect(alternates?.canonical).toBe(`${expected}/en/about`);
    expect(Object.values(alternates?.languages ?? {})).toEqual([`${expected}/about`, `${expected}/en/about`, `${expected}/about`]);
    const sitemaps = [await fetchXml('/sitemap.xml', forged), await fetchXml('/en/sitemap.xml', { ...forged, 'x-site-locale': 'en', 'x-site-sitemap': 'en' })];
    for (const { text } of sitemaps) {
      expect(text).toContain(expected);
      expect(text).not.toContain('9999');
      expect(text).not.toContain('evil.test');
    }
    const txt = await (await robots(new Request(`http://${host}/robots.txt`, { headers: forged }), { params: Promise.resolve({ host }) })).text();
    expect(txt).toContain(`Sitemap: ${expected}/sitemap.xml`);
    expect(txt).not.toContain('9999');
  });
});
