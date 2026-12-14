import { describe, expect, it } from 'vitest';
import { EMBED_FRAME_SOURCES, EMBED_HOSTS, EMBED_MESSAGE, EmbedUrl, IFRAME_SANDBOX, embedHostOf } from './embed';

describe('embedHostOf', () => {
  it.each([
    ['https://www.youtube.com/embed/abc', 'www.youtube.com'],
    ['https://www.youtube-nocookie.com/embed/abc?start=4', 'www.youtube-nocookie.com'],
    ['https://player.vimeo.com/video/1', 'player.vimeo.com'],
    ['https://www.google.com/maps/embed?pb=x', 'www.google.com'],
    ['https://www.google.com/maps/embed/v1/place?q=Kyiv', 'www.google.com'],
    ['https://WWW.YouTube.com/embed/abc', 'www.youtube.com'],
  ])('accepts %s', (url, host) => {
    expect(embedHostOf(url)).toBe(host);
  });

  it.each([
    'http://www.youtube.com/embed/abc',
    '//www.youtube.com/embed/abc',
    'https://youtube.com.evil.com/embed/abc',
    'https://www.youtube.com.evil.com/embed/abc',
    'https://evil.com/?u=https://www.youtube.com/embed/abc',
    'https://evil.com/embed/abc#https://www.youtube.com',
    'https://www.youtube.com@evil.com/embed/abc',
    'https://user:pw@www.youtube.com/embed/abc',
    'https://www.youtube.com:8443/embed/abc',
    'https://www.youtube.com./embed/abc',
    'https://www.youtube.com/watch?v=abc',
    'https://www.youtube.com/embed/../watch',
    'https://www.youtube.com/embed/%2e%2e/watch',
    'https://www.youtube.com\\@evil.com/embed/abc',
    'https://www.google.com/search?q=x',
    'https://www.google.com/maps',
    'https://www.google.com/maps/embedx',
    'https://www.google.com/maps/embed/../search',
    'https://maps.google.com/maps/embed',
    'https://player.vimeo.com/api/x',
    'https://xn--wwwyoutube-6xb.com/embed/abc',
    'https://www.youtube.com/embed/a b',
    'https://www.youtube.com/embed/abc\n',
    'javascript:alert(1)',
    'data:text/html,x',
    'ftp://www.youtube.com/embed/abc',
    '/embed/abc',
    '',
    `https://www.youtube.com/embed/${'a'.repeat(2000)}`,
  ])('refuses %j', (url) => {
    expect(embedHostOf(url)).toBeUndefined();
  });

  it('refuses a value that is not a string', () => {
    expect(embedHostOf(undefined as never)).toBeUndefined();
    expect(embedHostOf(42 as never)).toBeUndefined();
  });
});

describe('EmbedUrl', () => {
  it('says what can be embedded in plain words', () => {
    const r = EmbedUrl.safeParse('https://evil.com/x');
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]!.message).toBe('This site cannot be embedded. Use a link from Google Maps, YouTube or Vimeo');
    expect(EMBED_MESSAGE).toBe('This site cannot be embedded. Use a link from Google Maps, YouTube or Vimeo');
    expect(EmbedUrl.safeParse('https://player.vimeo.com/video/1').success).toBe(true);
  });
});

describe('the lists', () => {
  it('names exactly the four hosts', () => {
    expect([...EMBED_HOSTS]).toEqual(['www.google.com', 'www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com']);
  });
  it('gives the page policy one https source per allowed address, never a bare wildcard or a bare google host', () => {
    expect(EMBED_FRAME_SOURCES.every((s) => s.startsWith('https://') && !s.includes('*'))).toBe(true);
    expect(EMBED_FRAME_SOURCES).not.toContain('https://www.google.com');
    expect(EMBED_FRAME_SOURCES).toContain('https://www.google.com/maps/embed');
    expect(EMBED_FRAME_SOURCES).toContain('https://www.youtube.com/embed/');
    expect(EMBED_FRAME_SOURCES).toContain('https://player.vimeo.com/video/');
  });
  it('lets the frame run its player but never navigate the page, submit forms or open dialogs', () => {
    expect(IFRAME_SANDBOX).toBe('allow-scripts allow-same-origin allow-popups');
    for (const bad of ['allow-top-navigation', 'allow-forms', 'allow-modals', 'allow-popups-to-escape-sandbox']) expect(IFRAME_SANDBOX).not.toContain(bad);
  });
});
