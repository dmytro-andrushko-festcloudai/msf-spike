import { describe, expect, it } from 'vitest';
import { localePath, parseLocalePath, prefixHref, prefixLinks, sitemapLocaleOf } from './locale-path';

const site = { locales: ['uk', 'en', 'pl'] };

describe('parseLocalePath', () => {
  it('reads a language prefix of the site and leaves the rest of the address', () => {
    expect(parseLocalePath('/en/about', site)).toEqual({ kind: 'serve', locale: 'en', path: '/about' });
    expect(parseLocalePath('/pl/products/p-1', site)).toEqual({ kind: 'serve', locale: 'pl', path: '/products/p-1' });
  });

  it('reads the prefix alone as the home page of that language', () => {
    expect(parseLocalePath('/en', site)).toEqual({ kind: 'serve', locale: 'en', path: '/' });
    expect(parseLocalePath('/en/', site)).toEqual({ kind: 'serve', locale: 'en', path: '/' });
  });

  it('keeps a trailing slash on the rest as it is', () => {
    expect(parseLocalePath('/en/about/', site)).toEqual({ kind: 'serve', locale: 'en', path: '/about/' });
  });

  it('serves an address without a prefix in the default language', () => {
    expect(parseLocalePath('/about', site)).toEqual({ kind: 'serve', locale: 'uk', path: '/about' });
    expect(parseLocalePath('/', site)).toEqual({ kind: 'serve', locale: 'uk', path: '/' });
  });

  it('answers 308 from the prefix of the default language to the address without it', () => {
    expect(parseLocalePath('/uk/about', site)).toEqual({ kind: 'redirect', location: '/about' });
    expect(parseLocalePath('/uk', site)).toEqual({ kind: 'redirect', location: '/' });
    expect(parseLocalePath('/uk/', site)).toEqual({ kind: 'redirect', location: '/' });
  });

  it('answers 308 from a prefix in capitals to the lower case one, so a page has one address', () => {
    expect(parseLocalePath('/EN/about', site)).toEqual({ kind: 'redirect', location: '/en/about' });
    expect(parseLocalePath('/UK/about', site)).toEqual({ kind: 'redirect', location: '/about' });
  });

  it('reads a code the site does not have as an ordinary page address', () => {
    expect(parseLocalePath('/de/about', site)).toEqual({ kind: 'serve', locale: 'uk', path: '/de/about' });
    expect(parseLocalePath('/pl/about', { locales: ['uk', 'en'] })).toEqual({ kind: 'serve', locale: 'uk', path: '/pl/about' });
  });

  it('treats the first language of the list as the default, whatever it is', () => {
    const en = { locales: ['en', 'uk'] };
    expect(parseLocalePath('/about', en)).toEqual({ kind: 'serve', locale: 'en', path: '/about' });
    expect(parseLocalePath('/en/about', en)).toEqual({ kind: 'redirect', location: '/about' });
    expect(parseLocalePath('/uk/about', en)).toEqual({ kind: 'serve', locale: 'uk', path: '/about' });
  });

  it('does not take a longer first segment for a prefix', () => {
    expect(parseLocalePath('/english/about', site)).toEqual({ kind: 'serve', locale: 'uk', path: '/english/about' });
    expect(parseLocalePath('/en-US/about', site)).toEqual({ kind: 'serve', locale: 'uk', path: '/en-US/about' });
  });

  it('never redirects to another host: leading slashes and backslashes are dropped', () => {
    for (const path of ['/uk//evil.test', '/uk///evil.test', '/uk/\\evil.test', '/uk/\\/evil.test', '/uk/%2F%2Fevil.test', '/EN//evil.test']) {
      const r = parseLocalePath(path, site);
      expect(r.kind).toBe('redirect');
      if (r.kind !== 'redirect') continue;
      expect(r.location.startsWith('/')).toBe(true);
      expect(r.location.startsWith('//')).toBe(false);
      expect(r.location.includes('\\')).toBe(false);
      expect(new URL(r.location, 'https://shop.test').origin).toBe('https://shop.test');
    }
  });

  it('keeps a colliding prototype key as a plain address', () => {
    expect(parseLocalePath('/__proto__/x', site)).toEqual({ kind: 'serve', locale: 'uk', path: '/__proto__/x' });
    expect(parseLocalePath('/constructor', site)).toEqual({ kind: 'serve', locale: 'uk', path: '/constructor' });
  });
});

describe('localePath', () => {
  it('puts the prefix of a language on an address, except for the default one', () => {
    expect(localePath('/about', 'en', site)).toBe('/en/about');
    expect(localePath('/', 'en', site)).toBe('/en');
    expect(localePath('/about', 'uk', site)).toBe('/about');
    expect(localePath('/', 'uk', site)).toBe('/');
  });
});

describe('prefixHref', () => {
  const en = (href: string) => prefixHref(href, 'en', site);

  it('puts the prefix on the address of a page of the site', () => {
    expect(en('/about')).toBe('/en/about');
    expect(en('/')).toBe('/en');
    expect(en('/products/p-1')).toBe('/en/products/p-1');
    expect(en('/cart?x=1#top')).toBe('/en/cart?x=1#top');
    expect(en('/?x=1')).toBe('/en?x=1');
    expect(en('/#top')).toBe('/en#top');
  });

  it('adds nothing in the default language', () => {
    expect(prefixHref('/about', 'uk', site)).toBe('/about');
    expect(prefixHref('/', 'uk', site)).toBe('/');
  });

  it('leaves external addresses and anchors alone', () => {
    for (const href of ['https://example.com/about', 'https://example.com', '#form', '#top']) expect(en(href)).toBe(href);
  });

  it('leaves an address that already names a language of the site, whatever its case', () => {
    for (const href of ['/en/about', '/en', '/pl/about', '/EN/about', '/en?x=1', '/uk/about']) expect(en(href)).toBe(href);
  });

  it('treats a first segment that is only like a language as a page', () => {
    expect(en('/english')).toBe('/en/english');
    expect(en('/de/about')).toBe('/en/de/about');
    expect(en('/en-US/about')).toBe('/en/en-US/about');
  });

  it('leaves the paths that are not pages', () => {
    for (const href of ['/media/a.pdf', '/api/shop/orders', '/block-assets/x.svg', '/stock/landscape-sand.svg', '/_next/x.js']) expect(en(href)).toBe(href);
  });

  it('never prefixes what is not a safe link, and never makes one from it', () => {
    for (const href of ['//evil.test', '/\\evil.test', '/\t/evil.test', 'javascript:alert(1)', 'http://example.com', '', ' /about', '/a b', '\\evil.test', 'data:text/html,x']) {
      expect(en(href), href).toBe(href);
    }
  });

  it('never yields a protocol relative or backslash address', () => {
    for (const href of ['/', '/about', '/?a=1', '/#x', '/%2F%2Fevil.test', '/..//evil.test']) {
      const out = en(href);
      expect(out.startsWith('//'), href).toBe(false);
      expect(out.includes('\\'), href).toBe(false);
    }
  });

  it('answers the language of the prefix only when it is a language of the site', () => {
    expect(prefixHref('/about', 'de', site)).toBe('/about');
    expect(prefixHref('/about', 'pl', { locales: ['uk', 'en'] })).toBe('/about');
    expect(prefixHref('/about', '__proto__', site)).toBe('/about');
  });
});

describe('prefixLinks', () => {
  const tree = {
    content: [
      { type: 'Link', props: { id: 'a', text: 'About', href: '/about' } },
      { type: 'Link', props: { id: 'b', text: 'Out', href: 'https://example.com/x' } },
      { type: 'Link', props: { id: 'c', text: 'Top', href: '#top' } },
      {
        type: 'Stack',
        props: {
          id: 's',
          children: [
            { type: 'Button', props: { id: 'd', label: '/not-a-link', href: '/shop' } },
            { type: 'Breadcrumbs', props: { id: 'e', items: [{ label: 'Home', href: '/' }, { label: 'Page' }] } },
          ],
        },
      },
    ],
    root: { props: { title: '/about', href: undefined } },
  };

  it('prefixes every link of the page, nested blocks and lists included, and only links', () => {
    const out = prefixLinks(tree, 'en', site) as typeof tree;
    expect(out.content[0]!.props).toMatchObject({ href: '/en/about', text: 'About' });
    expect(out.content[1]!.props.href).toBe('https://example.com/x');
    expect(out.content[2]!.props.href).toBe('#top');
    const inner = (out.content[3]!.props as { children: { props: Record<string, unknown> }[] }).children;
    expect(inner[0]!.props).toMatchObject({ href: '/en/shop', label: '/not-a-link' });
    expect((inner[1]!.props.items as { href?: string }[])[0]!.href).toBe('/en');
    expect(out.root.props.title).toBe('/about');
  });

  it('does not change the page it was given, so the cached copy stays as it is', () => {
    const before = JSON.stringify(tree);
    prefixLinks(tree, 'en', site);
    expect(JSON.stringify(tree)).toBe(before);
  });

  it('returns the page as it is in the default language', () => {
    expect(prefixLinks(tree, 'uk', site)).toBe(tree);
  });

  it('does not break on a link that is not text', () => {
    const odd = { content: [{ props: { href: 5 } }, { props: { href: null } }, { props: { href: ['/a'] } }] };
    expect(prefixLinks(odd, 'en', site)).toEqual(odd);
  });
});

describe('sitemapLocaleOf', () => {
  const site = { locales: ['uk', 'en'] };

  it('names the language of a language sitemap address, the default one included', () => {
    expect(sitemapLocaleOf('/en/sitemap.xml', site)).toBe('en');
    expect(sitemapLocaleOf('/uk/sitemap.xml', site)).toBe('uk');
  });

  it.each(['/sitemap.xml', '/pl/sitemap.xml', '/EN/sitemap.xml', '/en/sitemap.xml/', '/en/x/sitemap.xml', '/de/sitemap.xml', '/__proto__/sitemap.xml'])(
    'is nothing for %s',
    (path) => expect(sitemapLocaleOf(path, site)).toBeNull(),
  );
});
