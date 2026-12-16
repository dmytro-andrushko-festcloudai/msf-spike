import { describe, expect, it, vi } from 'vitest';
import { sniffImage } from './media';
import {
  AVIF_EXIF,
  AVIF_PICTURE,
  AVIF_XMP,
  JPEG_SCAN,
  WEBP_PICTURE,
  avif,
  avifWithMetadata,
  concat,
  indexOfText,
  jpeg,
  jpegWithMetadata,
  png,
  pngChunk,
  pngWithMetadata,
  webpAnimated,
  webpExtended,
  webpLossy,
  webpWithMetadata,
} from './media-fixtures';
import { InvalidImageError, stripImageMetadata } from './media-strip';

const LEAKS = ['GPS', 'Exif', 'http://ns.adobe.com/xap', 'secret', 'rdf', 'Photoshop', '8BIM'];
const leaks = (b: Uint8Array) => LEAKS.filter((t) => indexOfText(b, t) >= 0);
const contains = (b: Uint8Array, part: ArrayLike<number>) => Buffer.from(b).indexOf(Buffer.from(part as number[])) >= 0;
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe('stripImageMetadata', () => {
  describe('JPEG', () => {
    it('removes EXIF with GPS, XMP, IPTC and comments', () => {
      const out = stripImageMetadata(jpegWithMetadata(40, 30), 'image/jpeg');
      expect(leaks(out)).toEqual([]);
      expect(indexOfText(out, 'comment')).toBe(-1);
    });
    it('keeps the picture, the size, the colour profile and the file header', () => {
      const out = stripImageMetadata(jpegWithMetadata(40, 30), 'image/jpeg');
      expect(sniffImage(out)).toEqual({ mime: 'image/jpeg', width: 40, height: 30 });
      expect(contains(out, JPEG_SCAN)).toBe(true);
      expect(contains(out, text('icc-payload'))).toBe(true);
      expect(contains(out, text('JFIF'))).toBe(true);
    });
    it('keeps a rotated photo upright by writing back only the orientation', () => {
      const out = stripImageMetadata(jpegWithMetadata(40, 30, 6), 'image/jpeg');
      expect(leaks(out.slice(0, out.length)).filter((t) => t !== 'Exif')).toEqual([]);
      expect(indexOfText(out, 'GPS')).toBe(-1);
      const at = indexOfText(out, 'Exif');
      expect(at).toBeGreaterThan(0);
      // one tag: the entry count is 1 and its value is 6
      const tiffAt = at + 6;
      expect(out[tiffAt + 8]).toBe(0);
      expect(out[tiffAt + 9]).toBe(1);
      expect([...out.slice(tiffAt + 10, tiffAt + 12)]).toEqual([0x01, 0x12]);
      expect(out[tiffAt + 19]).toBe(6);
      expect(out.length).toBeLessThanOrEqual(jpegWithMetadata(40, 30, 6).length);
    });
    it('writes no EXIF when the orientation is 1 or missing', () => {
      expect(indexOfText(stripImageMetadata(jpegWithMetadata(40, 30, 1), 'image/jpeg'), 'Exif')).toBe(-1);
      expect(indexOfText(stripImageMetadata(jpegWithMetadata(40, 30), 'image/jpeg'), 'Exif')).toBe(-1);
    });
    it('never grows past the input plus the one orientation segment', () => {
      const file = jpegWithMetadata(40, 30, 8);
      expect(stripImageMetadata(file, 'image/jpeg').length).toBeLessThanOrEqual(file.length + 34);
    });
    it('drops bytes after the end of the picture', () => {
      const out = stripImageMetadata(concat(jpegWithMetadata(40, 30), text('trailing-secret')), 'image/jpeg');
      expect(indexOfText(out, 'trailing')).toBe(-1);
    });
    it('keeps a plain file as it is', () => {
      expect(sniffImage(stripImageMetadata(jpeg(5, 6), 'image/jpeg'))).toEqual({ mime: 'image/jpeg', width: 5, height: 6 });
    });
    it('rejects a segment that runs past the end', () => {
      const file = jpegWithMetadata(40, 30);
      expect(() => stripImageMetadata(file.slice(0, 60), 'image/jpeg')).toThrow(InvalidImageError);
      const hostile = concat([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2, 3]);
      expect(() => stripImageMetadata(hostile, 'image/jpeg')).toThrow(InvalidImageError);
    });
    it('rejects a file that never ends its picture', () => {
      const file = jpegWithMetadata(40, 30);
      expect(() => stripImageMetadata(file.slice(0, file.length - 2), 'image/jpeg')).toThrow(InvalidImageError);
    });
    it('copies the file in a few ranges however many tiny markers it holds', () => {
      const flood = Array.from({ length: 200_000 }, (_, i) => (i % 2 ? [0xff, 0x01] : [0xff, 0xd0])).flat();
      const file = concat([0xff, 0xd8], flood, [0xff, 0xc0, 0, 11, 8, 0, 8, 0, 8, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0xff, 0xd9]);
      const views = vi.spyOn(Uint8Array.prototype, 'subarray');
      const out = stripImageMetadata(file, 'image/jpeg');
      const calls = views.mock.calls.length;
      views.mockRestore();
      expect(calls).toBeLessThan(100);
      expect(out).toEqual(file);
    });
    it.each([
      ['a dropped empty comment between markers', [0xff, 0xd0, 0xff, 0xfe, 0, 2], [0xff, 0xd0]],
      ['fill bytes before each marker', [0xff, 0xff, 0x01], [0xff, 0x01]],
    ])('allocates nothing per piece when kept and dropped bytes alternate: %s', (_, unit, kept) => {
      const tail = [0xff, 0xc0, 0, 11, 8, 0, 8, 0, 8, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0xff, 0xd9];
      const repeat = (n: number) => Array.from({ length: n }, () => unit).flat();
      const file = concat([0xff, 0xd8], repeat(100_000), tail);
      const views = vi.spyOn(Uint8Array.prototype, 'subarray');
      const out = stripImageMetadata(file, 'image/jpeg');
      const calls = views.mock.calls.length;
      views.mockRestore();
      expect(calls).toBeLessThan(10);
      expect(out).toEqual(concat([0xff, 0xd8], Array.from({ length: 100_000 }, () => kept).flat(), tail));
    });
    it('copies PNG and WebP chunk by chunk without a view per chunk', () => {
      const many = Array.from({ length: 20_000 }, () => pngChunk('IDAT', [1, 2, 3])).flat();
      const base = png(3, 4);
      const file = concat(base.slice(0, base.length - 12), many, base.slice(base.length - 12));
      const views = vi.spyOn(Uint8Array.prototype, 'subarray');
      expect(stripImageMetadata(file, 'image/png')).toEqual(file);
      const body = [...text('WEBP'), ...text('VP8X'), 10, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 5, 0, 0, ...Array.from({ length: 20_000 }, () => [...text('JUNK'), 2, 0, 0, 0, 1, 2]).flat()];
      const webp = concat(text('RIFF'), [body.length & 255, (body.length >> 8) & 255, (body.length >> 16) & 255, 0], body);
      expect(stripImageMetadata(webp, 'image/webp')).toEqual(webp);
      const calls = views.mock.calls.length;
      views.mockRestore();
      expect(calls).toBeLessThan(10);
    });
    it('keeps only the 16-byte JFIF header and clears the thumbnail', () => {
      const jfif = [0xff, 0xe0, 0, 19, ...text('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 2, 1, 9, 9, 9];
      const file = concat([0xff, 0xd8], jfif, jpeg(5, 6).slice(2));
      const out = stripImageMetadata(file, 'image/jpeg');
      expect([...out.slice(2, 20)]).toEqual([0xff, 0xe0, 0, 16, ...text('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
      expect(out[20]).toBe(0xff);
      expect(sniffImage(out)?.width).toBe(5);
    });
    it('rejects a segment length below 2', () => {
      expect(() => stripImageMetadata(concat([0xff, 0xd8, 0xff, 0xfe, 0, 1, 0xff, 0xd9]), 'image/jpeg')).toThrow(InvalidImageError);
    });
  });

  describe('PNG', () => {
    it('removes text, XMP, time and EXIF chunks', () => {
      const out = stripImageMetadata(pngWithMetadata(20, 10), 'image/png');
      expect(leaks(out)).toEqual([]);
      for (const t of ['tEXt', 'iTXt', 'zTXt', 'tIME', 'eXIf']) expect(indexOfText(out, t)).toBe(-1);
    });
    it('keeps the profile, the picture and the checksums of kept chunks', () => {
      const out = stripImageMetadata(pngWithMetadata(20, 10), 'image/png');
      expect(sniffImage(out)).toEqual({ mime: 'image/png', width: 20, height: 10 });
      const iccp = pngChunk('iCCP', [...text('icc'), 0, 0, ...text('profile-bytes')]);
      const idat = pngChunk('IDAT', text('picture-data'));
      expect(contains(out, iccp)).toBe(true);
      expect(contains(out, idat)).toBe(true);
    });
    it('keeps the rotation as a single tag', () => {
      const out = stripImageMetadata(pngWithMetadata(20, 10, 3), 'image/png');
      expect(indexOfText(out, 'eXIf')).toBeGreaterThan(0);
      expect(indexOfText(out, 'GPS')).toBe(-1);
      expect(out.length).toBeLessThanOrEqual(pngWithMetadata(20, 10, 3).length);
      const at = indexOfText(out, 'eXIf') + 4;
      expect([...out.slice(at, at + 4)]).toEqual([77, 77, 0, 42]);
      expect(out[at + 9]).toBe(1);
      expect(out[at + 19]).toBe(3);
    });
    it('drops bytes after IEND', () => {
      const out = stripImageMetadata(concat(pngWithMetadata(20, 10), text('after-secret')), 'image/png');
      expect(indexOfText(out, 'after')).toBe(-1);
    });
    it('accepts the plain fixture', () => {
      expect(sniffImage(stripImageMetadata(png(3, 4), 'image/png'))).toEqual({ mime: 'image/png', width: 3, height: 4 });
    });
    it('keeps only known picture chunks: C2PA, unknown and private chunks are gone', () => {
      const base = pngWithMetadata(20, 10);
      const iend = base.length - 12;
      const extras = [...pngChunk('caBX', text('c2pa-secret')), ...pngChunk('prVW', text('preview-secret')), ...pngChunk('abCd', text('private-secret')), ...pngChunk('sPLT', text('splt-secret'))];
      const out = stripImageMetadata(concat(base.slice(0, iend), extras, base.slice(iend)), 'image/png');
      expect(leaks(out)).toEqual([]);
      for (const t of ['caBX', 'prVW', 'abCd', 'sPLT']) expect(indexOfText(out, t)).toBe(-1);
      expect(sniffImage(out)).toEqual({ mime: 'image/png', width: 20, height: 10 });
      expect(contains(out, pngChunk('IDAT', text('picture-data')))).toBe(true);
    });
    it('rejects a file without IEND', () => {
      const file = png(3, 4);
      expect(() => stripImageMetadata(file.slice(0, file.length - 12), 'image/png')).toThrow(InvalidImageError);
    });
    it('rejects a chunk longer than the file and a cut chunk', () => {
      const file = pngWithMetadata(20, 10);
      expect(() => stripImageMetadata(file.slice(0, file.length - 7), 'image/png')).toThrow(InvalidImageError);
      const hostile = concat(file.slice(0, 8), [0xff, 0xff, 0xff, 0xff], text('tEXt'), [1, 2, 3, 4, 5, 6, 7, 8]);
      expect(() => stripImageMetadata(hostile, 'image/png')).toThrow(InvalidImageError);
    });
  });

  describe('WebP', () => {
    it('removes the EXIF and XMP chunks and their flags and fixes the size', () => {
      const out = stripImageMetadata(webpWithMetadata(8, 9), 'image/webp');
      expect(leaks(out)).toEqual([]);
      expect(indexOfText(out, 'EXIF')).toBe(-1);
      expect(indexOfText(out, 'XMP ')).toBe(-1);
      expect(out[20]! & 0x0c).toBe(0);
      expect(out[20]! & 0x20).toBe(0x20);
      const riffSize = out[4]! | (out[5]! << 8) | (out[6]! << 16) | (out[7]! << 24);
      expect(riffSize).toBe(out.length - 8);
    });
    it('keeps the profile and the picture', () => {
      const out = stripImageMetadata(webpWithMetadata(8, 9), 'image/webp');
      expect(sniffImage(out)).toEqual({ mime: 'image/webp', width: 8, height: 9 });
      expect(indexOfText(out, 'ICCP')).toBeGreaterThan(0);
      expect(contains(out, WEBP_PICTURE)).toBe(true);
    });
    it('accepts the plain fixtures', () => {
      expect(sniffImage(stripImageMetadata(webpLossy(5, 6), 'image/webp'))?.width).toBe(5);
      expect(sniffImage(stripImageMetadata(webpExtended(5, 6), 'image/webp'))?.height).toBe(6);
    });
    it('passes an animated file through intact', () => {
      const file = webpAnimated(8, 9);
      expect(stripImageMetadata(file, 'image/webp')).toEqual(file);
    });
    it('rejects a chunk past the end and a wrong total size', () => {
      const file = webpWithMetadata(8, 9);
      expect(() => stripImageMetadata(file.slice(0, file.length - 10), 'image/webp')).toThrow(InvalidImageError);
      const hostile = Uint8Array.from(file);
      hostile.set([0xff, 0xff, 0xff, 0x7f], 4);
      expect(() => stripImageMetadata(hostile, 'image/webp')).toThrow(InvalidImageError);
      const chunk = Uint8Array.from(file);
      chunk.set([0xff, 0xff, 0xff, 0x7f], 16 + 0);
      expect(() => stripImageMetadata(chunk, 'image/webp')).toThrow(InvalidImageError);
    });
  });

  describe('AVIF', () => {
    const zeros = (n: number) => new Array(n).fill(0);
    it('zeroes the Exif and XMP items in place', () => {
      const file = avifWithMetadata(16, 8);
      const out = stripImageMetadata(file, 'image/avif');
      expect(out.length).toBe(file.length);
      expect(leaks(out).filter((t) => t !== 'Exif' && t !== 'rdf')).toEqual([]);
      expect(indexOfText(out, 'xap')).toBe(-1);
      expect(contains(out, zeros(AVIF_EXIF.length))).toBe(true);
      expect(contains(out, zeros(AVIF_XMP.length))).toBe(true);
    });
    it('leaves the picture and the size alone', () => {
      const out = stripImageMetadata(avifWithMetadata(16, 8), 'image/avif');
      expect(sniffImage(out)).toEqual({ mime: 'image/avif', width: 16, height: 8 });
      expect(contains(out, AVIF_PICTURE)).toBe(true);
    });
    it('accepts a file with no item list', () => {
      expect(sniffImage(stripImageMetadata(avif(4, 4), 'image/avif'))).toEqual({ mime: 'image/avif', width: 4, height: 4 });
    });
    it('rejects data kept somewhere other than the file body', () => {
      expect(() => stripImageMetadata(avifWithMetadata(16, 8, { constructionMethod: 1 }), 'image/avif')).toThrow(InvalidImageError);
    });
    it('rejects an item that points past the end of the file', () => {
      expect(() => stripImageMetadata(avifWithMetadata(16, 8, { exifOffsetPastEnd: 1000 }), 'image/avif')).toThrow(InvalidImageError);
    });
    it('rejects an item list it does not understand', () => {
      expect(() => stripImageMetadata(avifWithMetadata(16, 8, { infeVersion: 1 }), 'image/avif')).toThrow(InvalidImageError);
    });
    it('rejects bytes after the last box', () => {
      expect(() => stripImageMetadata(avifWithMetadata(16, 8, { extraTopLevel: text('tail-GPS') }), 'image/avif')).toThrow(InvalidImageError);
    });
    it('rejects a box longer than the file', () => {
      const file = Uint8Array.from(avifWithMetadata(16, 8));
      file.set([0x7f, 0xff, 0xff, 0xff], 24);
      expect(() => stripImageMetadata(file, 'image/avif')).toThrow(InvalidImageError);
    });
    it('zeroes a free or uuid box at the top level', () => {
      const extra = [0, 0, 0, 16, ...text('free'), ...text('GPS-hide')];
      const out = stripImageMetadata(avifWithMetadata(16, 8, { extraTopLevel: extra }), 'image/avif');
      expect(indexOfText(out, 'GPS')).toBe(-1);
    });
  });
});

describe('stripImageMetadata for SVG', () => {
  const svg = (inner: string) => new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6">${inner}</svg>`);
  const show = (b: Uint8Array) => new TextDecoder().decode(b);

  it('removes comments and metadata blocks and keeps the drawing and its size', () => {
    const out = stripImageMetadata(svg('<!-- author: secret --><metadata><rdf:RDF>secret</rdf:RDF></metadata><path d="M0 0L8 6"/>'), 'image/svg+xml');
    expect(show(out)).not.toContain('secret');
    expect(show(out)).toContain('<path d="M0 0L8 6"/>');
    expect(sniffImage(out)).toEqual({ mime: 'image/svg+xml', width: 8, height: 6 });
  });
  it('refuses bytes that are not UTF-8', () => {
    expect(() => stripImageMetadata(new Uint8Array([0xff, 0xfe, 0x3c]), 'image/svg+xml')).toThrow();
  });
});
