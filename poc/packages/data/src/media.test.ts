import { describe, expect, it } from 'vitest';
import { ForbiddenError } from './errors';
import { MEDIA_LIMITS, MEDIA_MESSAGES, UploadGoneError, signUploadToken, sniffImage, verifyUploadToken } from './media';
import { avif, bytes, jpeg, png, webpExtended, webpLossless, webpLossy } from './media-fixtures';

describe('MEDIA_LIMITS', () => {
  it('limits the file by its size only: 5 MB, five image types, no limit on pixels', () => {
    expect(MEDIA_LIMITS.maxBytes).toBe(5 * 1024 * 1024);
    expect([...MEDIA_LIMITS.mimeTypes]).toEqual(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/svg+xml']);
    expect(Object.keys(MEDIA_LIMITS).sort()).toEqual(['maxBytes', 'mimeTypes']);
  });
  it('tells the person what to do in plain words', () => {
    expect(MEDIA_MESSAGES.type).toBe('This file type is not supported. Use JPG, PNG, WebP, AVIF or SVG up to 5 MB');
    expect(MEDIA_MESSAGES.tooLarge).toBe('This file is too large. Use a file up to 5 MB');
    expect(MEDIA_MESSAGES.empty).toBe('This file is empty');
  });
});

describe('sniffImage', () => {
  it.each([
    ['png', png(640, 480), 'image/png', 640, 480],
    ['jpeg', jpeg(1920, 1080), 'image/jpeg', 1920, 1080],
    ['lossy webp', webpLossy(300, 200), 'image/webp', 300, 200],
    ['lossless webp', webpLossless(300, 200), 'image/webp', 300, 200],
    ['extended webp', webpExtended(4000, 3000), 'image/webp', 4000, 3000],
    ['avif', avif(800, 600), 'image/avif', 800, 600],
  ])('reads the type and size of a %s from its header', (_, file, mime, width, height) => {
    expect(sniffImage(file)).toEqual({ mime, width, height });
  });

  it.each([
    ['a plain SVG with a size', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"></svg>', 120, 40],
    ['a viewBox', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><path d="M0 0"/></svg>\n', 64, 32],
    ['no size at all', '<svg xmlns="http://www.w3.org/2000/svg"></svg>', 300, 150],
    ['a prolog and a doctype', '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg width="10px" height="20px"></svg>', 10, 20],
    ['an empty self-closing root', '<svg xmlns="http://www.w3.org/2000/svg" width="5" height="5"/>', 5, 5],
    ['a script inside, which only the serving headers stop for now', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>', 300, 150],
  ])('reads %s as an SVG', (_n, text, width, height) => {
    expect(sniffImage(bytes(text))).toEqual({ mime: 'image/svg+xml', width, height });
  });

  it('does not limit the pixel size: a huge header is read, never decoded', () => {
    expect(sniffImage(png(60000, 60000))).toEqual({ mime: 'image/png', width: 60000, height: 60000 });
  });

  it.each([
    ['an SVG with a byte order mark', new Uint8Array([0xef, 0xbb, 0xbf, ...bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>')])],
    ['an SVG in UTF-16', new Uint8Array([0xff, 0xfe, ...[...'<svg></svg>'].flatMap((c) => [c.charCodeAt(0), 0])])],
    ['HTML that contains an SVG', bytes('<html><svg></svg></html>')],
    ['HTML after an SVG', bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg><script>alert(1)</script>')],
    ['an SVG that is not closed', bytes('<svg xmlns="http://www.w3.org/2000/svg"><g>')],
    ['an SVG-like tag name', bytes('<svgx></svgx>')],
    ['an SVG with entity definitions', bytes('<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaa">]><svg>&a;</svg>')],
    ['text before the SVG', bytes('hello <svg></svg>')],
    ['an SVG with a NUL byte', new Uint8Array([...bytes('<svg>'), 0, ...bytes('</svg>')])],
    ['HTML', bytes('<!doctype html><script>alert(1)</script>')],
    ['a PDF', bytes('%PDF-1.7\n')],
    ['a GIF', bytes('GIF89a\u0001\u0000\u0001\u0000')],
    ['an empty file', new Uint8Array()],
    ['a text file', bytes('hello')],
  ])('refuses %s', (_, file) => {
    expect(sniffImage(file)).toBeUndefined();
  });

  it.each([
    ['a PNG cut inside its header', png(10, 10).slice(0, 20)],
    ['a PNG whose first chunk is not a header', new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 0x74, 0x45, 0x58, 0x74, 0, 0, 0, 1, 0, 0, 0, 1])],
    ['a PNG of zero width', png(0, 5)],
    ['a JPEG with no frame header', new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2])],
    ['a JPEG cut after the signature', new Uint8Array([0xff, 0xd8, 0xff])],
    ['a RIFF that is not WebP', new Uint8Array([...bytes('RIFF'), 0, 0, 0, 0, ...bytes('WAVEfmt ')])],
    ['an MP4', new Uint8Array([0, 0, 0, 24, ...bytes('ftypisom'), 0, 0, 0, 0, ...bytes('isomiso2')])],
    ['an AVIF without a size', new Uint8Array([0, 0, 0, 24, ...bytes('ftypavif'), 0, 0, 0, 0, ...bytes('avifmif1')])],
  ])('refuses %s', (_, file) => {
    expect(sniffImage(file)).toBeUndefined();
  });

  it('trusts the content, not a name: a PNG body that is really HTML is refused, an HTML body behind a PNG signature too short to be one is refused', () => {
    expect(sniffImage(bytes('<html></html>'))).toBeUndefined();
    expect(sniffImage(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))).toBeUndefined();
  });

  it('survives random garbage and truncations of every format without throwing', () => {
    const files = [png(5, 5), jpeg(5, 5), webpLossy(5, 5), webpLossless(5, 5), webpExtended(5, 5), avif(5, 5)];
    for (const file of files) for (let n = 0; n <= file.length; n++) expect(() => sniffImage(file.slice(0, n))).not.toThrow();
    const noise = new Uint8Array(512).map((_, i) => (i * 37 + 11) & 255);
    expect(() => sniffImage(noise)).not.toThrow();
  });
});

describe('upload token', () => {
  const secret = 'test-secret-of-sixteen-chars-or-more';
  const claims = { assetId: '8f0a1b2c-1111-4222-8333-944455556666', maxBytes: MEDIA_LIMITS.maxBytes, expiresAt: 2_000_000 };

  it('comes back as it was signed', () => {
    expect(verifyUploadToken(secret, signUploadToken(secret, claims), 1_000_000)).toEqual(claims);
  });
  it('is refused after it expired', () => {
    expect(() => verifyUploadToken(secret, signUploadToken(secret, claims), 2_000_001)).toThrow(UploadGoneError);
  });
  it('is refused when any part is changed, one character at a time', () => {
    const token = signUploadToken(secret, claims);
    for (let i = 0; i < token.length; i++) {
      const flipped = token.slice(0, i) + (token[i] === 'a' ? 'b' : 'a') + token.slice(i + 1);
      expect(() => verifyUploadToken(secret, flipped, 1_000_000), `char ${i}`).toThrow(ForbiddenError);
    }
  });
  it('is refused with another secret, with a raised size limit and with a swapped asset', () => {
    const token = signUploadToken(secret, claims);
    expect(() => verifyUploadToken('another-secret-of-sixteen-chars', token, 1)).toThrow(ForbiddenError);
    const [id, , exp, sig] = token.split('.');
    expect(() => verifyUploadToken(secret, [id, String(claims.maxBytes * 10), exp, sig].join('.'), 1)).toThrow(ForbiddenError);
    expect(() => verifyUploadToken(secret, ['other', claims.maxBytes, exp, sig].join('.'), 1)).toThrow(ForbiddenError);
  });
  it.each(['', 'x', 'a.b', 'a.b.c.d.e', '....', 'a.1.2.', '\u0000'])('refuses the malformed token %j', (token) => {
    expect(() => verifyUploadToken(secret, token, 1)).toThrow(ForbiddenError);
  });
  it('refuses to sign with a short secret', () => {
    expect(() => signUploadToken('short', claims)).toThrow();
  });
});
