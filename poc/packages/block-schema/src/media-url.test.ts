import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaUrl, isMediaUrl, mediaHosts } from './media-url';

const KEY = 'tenant-a/websites/store-a/8f0a1b2c-1111-4222-8333-944455556666.png';

afterEach(() => vi.unstubAllEnvs());

describe('MediaUrl', () => {
  it.each([
    `/media/${KEY}`,
    '/media/tenant-a/library/8f0a1b2c-1111-4222-8333-944455556666.jpg',
    '/media/t_1/websites/s-2/abc-123.webp',
    '/media/t/websites/s/a.avif',
    '/block-assets/placeholder-16x9.svg',
    '/block-assets/placeholder-square.svg',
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
    '/media/t/websites/s/a.svg',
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
