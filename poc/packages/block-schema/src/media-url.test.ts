import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STOCK_MEDIA } from './stock-media';
import { MediaUrl, isMediaUrl, mediaHosts, withMediaBase } from './media-url';

const KEY = 'tenant-a/websites/store-a/8f0a1b2c-1111-4222-8333-944455556666.png';

afterEach(() => vi.unstubAllEnvs());

describe('MediaUrl', () => {
  it.each([
    `/media/${KEY}`,
    '/media/tenant-a/library/8f0a1b2c-1111-4222-8333-944455556666.jpg',
    '/media/t_1/websites/s-2/abc-123.webp',
    '/media/t/websites/s/a.avif',
    '/media/t/websites/s/a.svg',
    '/media/t/library/a-1.svg',
    '/block-assets/placeholder-16x9.svg',
    '/block-assets/placeholder-square.svg',
    '/stock/landscape-sand.svg',
    '/stock/portrait-slate.svg',
  ])('accepts %s', (url) => {
    expect(isMediaUrl(url)).toBe(true);
    expect(MediaUrl.safeParse(url).success).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'vbscript:x',
    '//evil.com/media/t/websites/s/a.png',
    '/\\evil.com/media/t/websites/s/a.png',
    'http://example.com/media/t/websites/s/a.png',
    'https://evil.com/media/t/websites/s/a.png',
    'https://example.com/photo.jpg',
    '/photo.jpg',
    '/placeholder.png',
    '/media/',
    '/media',
    '/media/t/websites/s/a.gif',
    '/media/t/websites/s/a.png.exe',
    '/media/t/websites/s/a',
    '/media/t/websites/s/../../x/a.png',
    '/media/t/websites/s/%2e%2e/a.png',
    '/media/t/websites/s/a.png?x=1',
    '/media/t/websites/s/a.png#x',
    '/media/t/websites/s/a b.png',
    '/media/t/websites/s/a".png',
    '/media/t/websites/s/a(.png',
    '/media/t/websites/s/a).png',
    "/media/t/websites/s/a'.png",
    '/media/t/websites/s/a;.png',
    '/media/t/websites/s/a\\.png',
    '/media/t/websites/s/a.png\n',
    '/media/t/websites/s/a.png\u0000',
    '/media/t/other/s/a.png',
    '/media/t/websites/s/a.png/more',
    '/media/t//a.png',
    '/media/url(x)/websites/s/a.png',
    '/block-assets/../media/x.png',
    '/block-assets/a/b.svg',
    '/block-assets/a.html',
    '/block-assets/A.svg',
    '/stock/unknown.svg',
    '/stock/landscape-sand.png',
    '/stock/landscape-sand.svg?x=1',
    '/stock/landscape-sand.svg#x',
    '/stock/../media/t/library/a.png',
    '/stock/..%2fmedia/a.svg',
    '/stock/%6candscape-sand.svg',
    '/stock/landscape-sand.svg/',
    '/stock//landscape-sand.svg',
    '//stock/landscape-sand.svg',
    '/stock/Landscape-sand.svg',
    '/stock/landscape-sand.svg\n',
    '/stock/landscape-sand.svg\u0000',
    '/stock/',
    '/stock',
    'http://localhost/stock/landscape-sand.svg',
    'https://evil.com/stock/landscape-sand.svg',
    `/media/${'a'.repeat(2001)}.png`,
    '',
  ])('refuses %j', (url) => {
    expect(isMediaUrl(url)).toBe(false);
    expect(MediaUrl.safeParse(url).success).toBe(false);
  });

  it('refuses what is not a string', () => {
    for (const value of [undefined, null, 5, {}, [], ['/media/t/library/a.png']]) expect(isMediaUrl(value)).toBe(false);
  });

  it('says in plain words what to do', () => {
    const r = MediaUrl.safeParse('https://example.com/photo.jpg');
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]!.message).toBe('Choose an image from the media library');
  });
});

describe('shared pictures', () => {
  it('are exactly the closed list, each with its author and licence', () => {
    expect(STOCK_MEDIA.length).toBeGreaterThanOrEqual(9);
    expect(new Set(STOCK_MEDIA.map((i) => i.id)).size).toBe(STOCK_MEDIA.length);
    for (const item of STOCK_MEDIA) {
      expect(item.url).toBe(`/stock/${item.slug}.svg`);
      expect(isMediaUrl(item.url)).toBe(true);
      expect(item).toMatchObject({ author: 'project', license: 'own' });
      expect(item.label.length).toBeGreaterThan(0);
      expect(item.width).toBeGreaterThan(0);
      expect(item.height).toBeGreaterThan(0);
    }
  });

  it('exist as files that are plain drawings: no script, no external reference, no event handler', () => {
    const dir = fileURLToPath(new URL('../../../apps/storefront/public/stock/', import.meta.url));
    expect(readdirSync(dir).filter((f) => !f.startsWith('product-')).sort()).toEqual(STOCK_MEDIA.map((i) => `${i.slug}.svg`).sort());
    for (const item of STOCK_MEDIA) {
      const svg = readFileSync(`${dir}${item.slug}.svg`, 'utf8');
      expect(svg).toMatch(new RegExp(`width="${item.width}" height="${item.height}"`));
      expect(svg).not.toMatch(/<script|<foreignObject|<image|<use|<style|\son[a-z]+=|href=|url\(|javascript:|<!ENTITY|<!DOCTYPE/i);
      expect(svg.match(/https?:\/\/[^"' ]+/g) ?? []).toEqual(['http://www.w3.org/2000/svg']);
    }
  });
});

describe('media hosts', () => {
  it('are none by default, so only paths of the site itself pass', () => {
    expect(mediaHosts()).toEqual([]);
    expect(isMediaUrl(`https://cdn.example.com/media/${KEY}`)).toBe(false);
  });

  it('come from MEDIA_HOSTS and let a file of the library be addressed on that host only', () => {
    vi.stubEnv('MEDIA_HOSTS', 'cdn.example.com, media.example.org');
    expect(mediaHosts()).toEqual(['cdn.example.com', 'media.example.org']);
    expect(isMediaUrl(`https://cdn.example.com/media/${KEY}`)).toBe(true);
    expect(isMediaUrl(`https://media.example.org/media/${KEY}`)).toBe(true);
    for (const url of [
      `https://cdn.example.com.evil.com/media/${KEY}`,
      `https://evil.com/media/${KEY}`,
      `https://cdn.example.com@evil.com/media/${KEY}`,
      `https://user@cdn.example.com/media/${KEY}`,
      `https://cdn.example.com:8443/media/${KEY}`,
      `http://cdn.example.com/media/${KEY}`,
      `https://cdn.example.com/other/${KEY}`,
      `https://cdn.example.com/media/${KEY}?x=1`,
      `https://CDN.example.com/media/${KEY}`,
    ]) {
      expect(isMediaUrl(url), url).toBe(false);
    }
  });

  it('ignore an entry that is not a plain host name', () => {
    vi.stubEnv('MEDIA_HOSTS', 'good.example.com,*.evil.com,http://x.com,a b,x.com/path,,localhost:3000,');
    expect(mediaHosts()).toEqual(['good.example.com']);
  });
});

describe('withMediaBase', () => {
  it.each([
    ['/media/t/library/a1.png', 'https://shop.example.com', 'https://shop.example.com/media/t/library/a1.png'],
    ['/stock/square-sea.svg', 'http://localhost:3100', 'http://localhost:3100/stock/square-sea.svg'],
    ['/block-assets/placeholder-square.svg', 'http://localhost:3100', 'http://localhost:3100/block-assets/placeholder-square.svg'],
  ])('puts the address of the storefront before the path %s', (path, base, expected) => {
    expect(withMediaBase(path, base)).toBe(expected);
  });

  it('leaves everything else as it is, so an address of the page itself is never rewritten', () => {
    expect(withMediaBase('/media/t/library/a1.png', undefined)).toBe('/media/t/library/a1.png');
    expect(withMediaBase('https://cdn.example.com/media/t/library/a1.png', 'https://shop.example.com')).toBe('https://cdn.example.com/media/t/library/a1.png');
    expect(withMediaBase('/products/mug', 'https://shop.example.com')).toBe('/products/mug');
  });

  it.each(['javascript:alert(1)', 'https://shop.example.com/path', '//evil.com', 'https://a"b.com', 'https://shop.example.com\\evil.com', "https://x.com'", 'ftp://shop.example.com', ''])(
    'ignores the base %j, which is not a plain address of a site',
    (base) => {
      expect(withMediaBase('/media/t/library/a1.png', base)).toBe('/media/t/library/a1.png');
    },
  );
});
