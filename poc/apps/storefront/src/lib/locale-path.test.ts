import { describe, expect, it } from 'vitest';
import { localePath, parseLocalePath } from './locale-path';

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
