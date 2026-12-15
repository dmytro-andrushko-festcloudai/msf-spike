import { describe, expect, it } from 'vitest';
import { buildMetadata, pageAlternates, siteOrigin, sitemapIndexXml, sitemapUrlsetXml, xmlEscape } from './seo';

const none = { titleTemplate: '', description: '' };

describe('buildMetadata title', () => {
  it.each([
    ['Catalog', 'Coffee', none, 'Catalog | Coffee'],
    ['', 'Coffee', none, 'Coffee'],
    ['Catalog', 'Coffee', { ...none, titleTemplate: '%page_title% — store' }, 'Catalog — store'],
    ['Catalog', 'Coffee', { ...none, titleTemplate: 'Buy: %page_title%' }, 'Buy: Catalog'],
    ['', 'Coffee', { ...none, titleTemplate: '%page_title% | My brand' }, 'Coffee | My brand'],
    ['Catalog', 'Coffee', { ...none, titleTemplate: 'Brand only' }, 'Brand only'],
  ])('page %j site %j seo %j -> %j', (pageTitle, siteName, seo, expected) => {
    expect(buildMetadata({ pageTitle, siteName, seo }).title).toBe(expected);
  });

  it('treats a missing page title as empty', () => {
    expect(buildMetadata({ pageTitle: undefined, siteName: 'Coffee', seo: none }).title).toBe('Coffee');
  });
});

describe('buildMetadata description', () => {
  it('prefers the page description, then the site default, then nothing', () => {
    const seo = { ...none, description: 'Site' };
    expect(buildMetadata({ pageTitle: 'a', pageDescription: 'Page', siteName: 's', seo }).description).toBe('Page');
    expect(buildMetadata({ pageTitle: 'a', pageDescription: '', siteName: 's', seo }).description).toBe('Site');
    expect(buildMetadata({ pageTitle: 'a', siteName: 's', seo }).description).toBe('Site');
    expect(buildMetadata({ pageTitle: 'a', siteName: 's', seo: none }).description).toBeUndefined();
  });
});

describe('buildMetadata values', () => {
  it('passes long and markup-like values through unchanged', () => {
    const long = 'я'.repeat(5000) // uk-input: multi-byte characters;
    const m = buildMetadata({ pageTitle: long, pageDescription: '<b>&"</b>', siteName: 's', seo: none });
    expect(m.title).toBe(`${long} | s`);
    expect(m.description).toBe('<b>&"</b>');
  });
});

describe('xmlEscape', () => {
  it('escapes the five characters XML reads as markup', () => {
    expect(xmlEscape(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;');
  });
});

describe('siteOrigin', () => {
  it('uses the resolved host, with the port of the request and a known protocol', () => {
    expect(siteOrigin('Store-A.localhost:3100', 'https', 'store-a.localhost')).toBe('https://store-a.localhost:3100');
    expect(siteOrigin('shop.example.', null, 'shop.example')).toBe('http://shop.example');
    expect(siteOrigin('shop.example:65535', null, 'shop.example')).toBe('http://shop.example:65535');
  });

  it.each([
    ['shop.test:65536'],
    ['shop.test:0'],
    ['shop.test:99999999'],
    ['shop.test:80a'],
    ['shop.test:'],
  ])('leaves a port that is not 1 to 65535 out: %j', (host) => {
    expect(siteOrigin(host, 'http', 'shop.test')).toBe('http://shop.test');
  });

  it.each([
    ['evil.test'],
    ['evil.test:3000'],
    ['shop.test@evil.test'],
    ['shop.test/x'],
    ['shop test'],
    ['<script>.test'],
    ['shop.test"><x'],
    ['a:b:3000'],
    [''],
    [null],
  ])('never takes %j in place of the resolved host', (host) => {
    expect(siteOrigin(host, 'http', 'shop.test')).toBe('http://shop.test');
  });

  it('never takes a protocol outside http and https', () => {
    expect(siteOrigin('a.test', 'javascript', 'a.test')).toBe('http://a.test');
    expect(siteOrigin('a.test', 'https://evil.test/', 'a.test')).toBe('http://a.test');
    expect(siteOrigin('a.test', 'HTTPS', 'a.test')).toBe('http://a.test');
  });
});

describe('pageAlternates', () => {
  const site = { locales: ['uk', 'en', 'pl'] };
  const origin = 'https://shop.test';

  it('points the canonical at the page itself, with its language prefix', () => {
    expect(pageAlternates({ origin, site, locale: 'en', path: '/about', published: ['en'] }).canonical).toBe('https://shop.test/en/about');
    expect(pageAlternates({ origin, site, locale: 'uk', path: '/about', published: ['uk'] }).canonical).toBe('https://shop.test/about');
    expect(pageAlternates({ origin, site, locale: 'en', path: '/', published: ['en'] }).canonical).toBe('https://shop.test/en');
  });

  it('lists only the published languages and sends x-default to the default one', () => {
    const { languages } = pageAlternates({ origin, site, locale: 'en', path: '/about', published: ['uk', 'en'] });
    expect(languages).toEqual({
      uk: 'https://shop.test/about',
      en: 'https://shop.test/en/about',
      'x-default': 'https://shop.test/about',
    });
  });

  it('has no x-default when the default language has not published the page', () => {
    const { languages } = pageAlternates({ origin, site, locale: 'en', path: '/about', published: ['en', 'pl'] });
    expect(languages).toEqual({ en: 'https://shop.test/en/about', pl: 'https://shop.test/pl/about' });
  });

  it('leaves the language list out for a page published in one language', () => {
    expect(pageAlternates({ origin, site, locale: 'uk', path: '/about', published: ['uk'] }).languages).toBeUndefined();
  });

  it('works for a site whose default language is English', () => {
    const { languages, canonical } = pageAlternates({ origin, site: { locales: ['en', 'pl'] }, locale: 'pl', path: '/', published: ['en', 'pl'] });
    expect(canonical).toBe('https://shop.test/pl');
    expect(languages).toEqual({ en: 'https://shop.test/', pl: 'https://shop.test/pl', 'x-default': 'https://shop.test/' });
  });

  it('ignores a language outside the site and outside the closed list', () => {
    const { languages } = pageAlternates({ origin, site: { locales: ['uk', 'en'] }, locale: 'uk', path: '/a', published: ['uk', 'pl', 'xx', '__proto__', 'en'] });
    expect(Object.keys(languages ?? {}).sort()).toEqual(['en', 'uk', 'x-default']);
  });
});

describe('sitemap documents', () => {
  it('escapes every location', () => {
    const xml = sitemapUrlsetXml(['https://a.test/x?a=1&b=<2>']);
    expect(xml).toContain('<loc>https://a.test/x?a=1&amp;b=&lt;2&gt;</loc>');
    expect(xml).not.toContain('<2>');
  });

  it('an index names the sitemap of each language under its own prefix, the default one too', () => {
    const xml = sitemapIndexXml('https://a.test', ['uk', 'en']);
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual(['https://a.test/uk/sitemap.xml', 'https://a.test/en/sitemap.xml']);
  });
});
