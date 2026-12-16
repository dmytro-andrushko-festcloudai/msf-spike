import type { ImageMime } from './media';

/** The file has a shape the stripper cannot follow safely; it is never stored. */
export class InvalidImageError extends Error {
  constructor(message = 'The image structure is not understood') {
    super(message);
    this.name = 'InvalidImageError';
  }
}

const bad = (): never => {
  throw new InvalidImageError();
};

const text = (b: Uint8Array, at: number, length: number) => {
  if (at < 0 || at + length > b.length) return bad();
  let s = '';
  for (let i = 0; i < length; i++) s += String.fromCharCode(b[at + i]!);
  return s;
};
const u8 = (b: Uint8Array, at: number) => (at >= 0 && at < b.length ? b[at]! : bad());
const u16be = (b: Uint8Array, at: number) => (u8(b, at) << 8) | u8(b, at + 1);
const u32be = (b: Uint8Array, at: number) => ((u8(b, at) << 24) | (u8(b, at + 1) << 16) | (u8(b, at + 2) << 8) | u8(b, at + 3)) >>> 0;
const u32le = (b: Uint8Array, at: number) => ((u8(b, at + 3) << 24) | (u8(b, at + 2) << 16) | (u8(b, at + 1) << 8) | u8(b, at)) >>> 0;
const asciiBytes = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

const ORIENTATION_TAG = 0x0112;

/** The Orientation (2 to 8) in a TIFF block; anything odd or missing, or 1, gives `undefined`. Never throws. */
function tiffOrientation(b: Uint8Array, start: number, end: number): number | undefined {
  try {
    const view = b.subarray(start, end);
    const order = text(view, 0, 2);
    if (order !== 'II' && order !== 'MM') return undefined;
    const le = order === 'II';
    const u16 = (at: number) => (le ? u8(view, at) | (u8(view, at + 1) << 8) : u16be(view, at));
    const u32 = (at: number) => (le ? u32le(view, at) : u32be(view, at));
    if (u16(2) !== 42) return undefined;
    const ifd = u32(4);
    const count = u16(ifd);
    for (let i = 0; i < count && i < 4096; i++) {
      const entry = ifd + 2 + i * 12;
      if (u16(entry) !== ORIENTATION_TAG) continue;
      if (u16(entry + 2) !== 3 || u32(entry + 4) !== 1) return undefined;
      const value = u16(entry + 8);
      return value >= 2 && value <= 8 ? value : undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** A TIFF block whose only tag is the orientation. */
const orientationTiff = (value: number) =>
  Uint8Array.from([...asciiBytes('MM'), 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0]);

/** Writes kept bytes straight into one buffer, so the work per piece is a copy and never an allocation. Adjacent input ranges merge into one copy. */
class Writer {
  private readonly out: Uint8Array;
  private readonly from: Buffer;
  private pos = 0;
  private start = -1;
  private stop = -1;
  constructor(source: Uint8Array, extra: number) {
    this.out = new Uint8Array(source.length + extra);
    this.from = Buffer.from(source.buffer, source.byteOffset, source.length);
  }
  range(start: number, stop: number) {
    if (start === this.stop) this.stop = stop;
    else {
      this.flush();
      this.start = start;
      this.stop = stop;
    }
  }
  literal(bytes: ArrayLike<number>) {
    this.flush();
    this.out.set(bytes, this.pos);
    this.pos += bytes.length;
  }
  /** Where the next byte will go. */
  get position() {
    this.flush();
    return this.pos;
  }
  insert(at: number, bytes: ArrayLike<number>) {
    this.flush();
    this.out.copyWithin(at + bytes.length, at, this.pos);
    this.out.set(bytes, at);
    this.pos += bytes.length;
  }
  patch(at: number, update: (value: number) => number) {
    this.flush();
    this.out[at] = update(this.out[at]!);
  }
  done() {
    this.flush();
    return this.out.slice(0, this.pos);
  }
  private flush() {
    if (this.start >= 0) {
      this.from.copy(this.out, this.pos, this.start, this.stop);
      this.pos += this.stop - this.start;
    }
    this.start = -1;
    this.stop = -1;
  }
}

const ORIENTATION_SEGMENT = 2 + 2 + 6 + 26;

const JFIF_HEADER = 18;

function stripJpeg(b: Uint8Array): Uint8Array {
  if (u8(b, 0) !== 0xff || u8(b, 1) !== 0xd8) return bad();
  const kept = new Writer(b, ORIENTATION_SEGMENT);
  kept.literal([0xff, 0xd8]);
  let orientation: number | undefined;
  let orientationAt = 2;
  let at = 2;
  for (;;) {
    if (u8(b, at) !== 0xff) return bad();
    const marker = u8(b, at + 1);
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker === 0xd9) {
      kept.range(at, at + 2);
      break;
    }
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      kept.range(at, at + 2);
      at += 2;
      continue;
    }
    const length = u16be(b, at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > b.length) return bad();
    if (marker >= 0xe0 && marker <= 0xef) {
      const body = at + 4;
      const head = text(b, body, Math.min(6, end - body));
      if (marker === 0xe1 && head === 'Exif\0\0' && orientation === undefined) orientation = tiffOrientation(b, body + 6, end);
      if (marker === 0xe0 && head.startsWith('JFIF\0') && length >= JFIF_HEADER - 2) {
        const header = b.slice(at, at + JFIF_HEADER);
        header.set([0, JFIF_HEADER - 2, ...header.slice(4, 16), 0, 0], 2);
        const first = kept.position === 2;
        kept.literal(header);
        if (first) orientationAt = kept.position;
      } else if (
        (marker === 0xe2 && text(b, body, Math.min(12, end - body)) === 'ICC_PROFILE\0') ||
        (marker === 0xee && head.startsWith('Adobe'))
      ) {
        kept.range(at, end);
      }
    } else if (marker !== 0xfe) {
      kept.range(at, end);
    }
    at = end;
    if (marker === 0xda) {
      const scanStart = at;
      for (;;) {
        if (at + 1 >= b.length) return bad();
        if (b[at] === 0xff && b[at + 1] !== 0x00 && !(b[at + 1]! >= 0xd0 && b[at + 1]! <= 0xd7)) break;
        at++;
      }
      kept.range(scanStart, at);
    }
  }
  if (orientation !== undefined) {
    const tiff = orientationTiff(orientation);
    const length = 2 + 6 + tiff.length;
    kept.insert(orientationAt, Uint8Array.from([0xff, 0xe1, length >> 8, length & 255, ...asciiBytes('Exif'), 0, 0, ...tiff]));
  }
  return kept.done();
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data: Uint8Array) => {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const PNG_KEPT = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT', 'cICP', 'mDCV', 'cLLI']);

function stripPng(b: Uint8Array): Uint8Array {
  if (b.length < 8 || text(b, 0, 8) !== '\x89PNG\r\n\x1a\n') return bad();
  const kept = new Writer(b, 12 + orientationTiff(2).length);
  kept.range(0, 8);
  let orientation: number | undefined;
  let beforeFirstData = -1;
  let ended = false;
  let at = 8;
  while (at < b.length) {
    const length = u32be(b, at);
    if (length > b.length - at - 12) return bad();
    const type = text(b, at + 4, 4);
    const end = at + 12 + length;
    if (type === 'eXIf' && orientation === undefined) orientation = tiffOrientation(b, at + 8, at + 8 + length);
    if (type === 'IDAT' && beforeFirstData < 0) beforeFirstData = kept.position;
    if (PNG_KEPT.has(type)) kept.range(at, end);
    at = end;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended) return bad();
  if (orientation !== undefined && beforeFirstData >= 0) {
    const body = orientationTiff(orientation);
    const typed = Uint8Array.from([...asciiBytes('eXIf'), ...body]);
    kept.insert(beforeFirstData, [...be32(body.length), ...typed, ...be32(crc32(typed))]);
  }
  return kept.done();
}

const WEBP_DROPPED = new Set(['EXIF', 'XMP ']);

function stripWebp(b: Uint8Array): Uint8Array {
  if (text(b, 0, 4) !== 'RIFF' || text(b, 8, 4) !== 'WEBP') return bad();
  const declared = u32le(b, 4) + 8;
  if (declared < 12 || declared > b.length) return bad();
  const kept = new Writer(b, 14);
  kept.literal([...asciiBytes('RIFF'), 0, 0, 0, 0, ...asciiBytes('WEBP')]);
  let size = 4;
  let at = 12;
  while (at < declared) {
    if (at + 8 > declared) return bad();
    const type = text(b, at, 4);
    const length = u32le(b, at + 4);
    const padded = length + (length & 1);
    if (length > declared - at - 8) return bad();
    const end = Math.min(at + 8 + padded, declared);
    if (!WEBP_DROPPED.has(type)) {
      if (type === 'VP8X' && length < 10) return bad();
      const chunkAt = kept.position;
      kept.range(at, end);
      if (type === 'VP8X') kept.patch(chunkAt + 8, (v) => v & ~0x0c);
      const odd = (end - at) % 2;
      if (odd) kept.literal([0]);
      size += end - at + odd;
    }
    at = end;
  }
  kept.patch(4, () => size & 255);
  kept.patch(5, () => (size >> 8) & 255);
  kept.patch(6, () => (size >> 16) & 255);
  kept.patch(7, () => (size >>> 24) & 255);
  return kept.done();
}

interface Box {
  type: string;
  start: number;
  payload: number;
  end: number;
}

function boxesIn(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at < to) {
    if (to - at < 8) return bad();
    let size = u32be(b, at);
    let header = 8;
    if (size === 1) {
      if (u32be(b, at + 8) !== 0) return bad();
      size = u32be(b, at + 12);
      header = 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < header || size > to - at) return bad();
    out.push({ type: text(b, at + 4, 4), start: at, payload: at + header, end: at + size });
    at += size;
    if (out.length > 4096) return bad();
  }
  return out;
}

const MAX_EXTENTS = 4096;
const ZEROED_ITEMS = new Set(['Exif', 'xml ', 'mime', 'uri ']);
const ZEROED_BOXES = new Set(['uuid', 'free', 'skip', 'udta']);

function stripAvif(input: Uint8Array): Uint8Array {
  const b = Uint8Array.from(input);
  const zero = (from: number, to: number) => b.fill(0, from, to);
  const top = boxesIn(b, 0, b.length);
  const metas = top.filter((x) => x.type === 'meta');
  if (metas.length > 1) return bad();
  for (const box of top) if (ZEROED_BOXES.has(box.type)) zero(box.payload, box.end);
  const meta = metas[0];
  if (!meta) return b;

  const children = boxesIn(b, meta.payload + 4, meta.end);
  const iinf = children.find((x) => x.type === 'iinf');
  const iloc = children.find((x) => x.type === 'iloc');
  if (!iinf) return b;

  const wiped = new Set<number>();
  const version = u8(b, iinf.payload);
  const countAt = iinf.payload + 4;
  const entriesAt = countAt + (version === 0 ? 2 : 4);
  for (const infe of boxesIn(b, entriesAt, iinf.end)) {
    if (infe.type !== 'infe') return bad();
    if (u8(b, infe.payload) < 2) return bad();
    const wide = u8(b, infe.payload) === 3;
    const id = wide ? u32be(b, infe.payload + 4) : u16be(b, infe.payload + 4);
    const typeAt = infe.payload + 4 + (wide ? 4 : 2) + 2;
    if (ZEROED_ITEMS.has(text(b, typeAt, 4))) wiped.add(id);
  }
  if (wiped.size === 0) return b;
  if (!iloc) return bad();

  const ilocVersion = u8(b, iloc.payload);
  if (ilocVersion > 2) return bad();
  let at = iloc.payload + 4;
  const sizes = u8(b, at);
  const bases = u8(b, at + 1);
  const offsetSize = sizes >> 4;
  const lengthSize = sizes & 15;
  const baseSize = bases >> 4;
  const indexSize = ilocVersion === 0 ? 0 : bases & 15;
  for (const s of [offsetSize, lengthSize, baseSize, indexSize]) if (s !== 0 && s !== 4 && s !== 8) return bad();
  at += 2;
  const number = (from: number, size: number) => {
    let n = 0n;
    for (let i = 0; i < size; i++) n = (n << 8n) | BigInt(u8(b, from + i));
    if (from + size > iloc.end) return bad();
    return n;
  };
  const itemCount = ilocVersion < 2 ? u16be(b, at) : u32be(b, at);
  at += ilocVersion < 2 ? 2 : 4;
  let extents = 0;
  const found = new Set<number>();
  for (let i = 0; i < itemCount; i++) {
    const id = ilocVersion < 2 ? u16be(b, at) : u32be(b, at);
    at += ilocVersion < 2 ? 2 : 4;
    let method = 0;
    if (ilocVersion >= 1) {
      method = u16be(b, at) & 15;
      at += 2;
    }
    const reference = u16be(b, at);
    at += 2;
    const base = number(at, baseSize);
    at += baseSize;
    const extentCount = u16be(b, at);
    at += 2;
    const target = wiped.has(id);
    if (target && (method !== 0 || reference !== 0 || extentCount === 0)) return bad();
    for (let e = 0; e < extentCount; e++) {
      if (++extents > MAX_EXTENTS) return bad();
      at += indexSize;
      const offset = number(at, offsetSize);
      at += offsetSize;
      const length = number(at, lengthSize);
      at += lengthSize;
      if (!target) continue;
      const from = base + offset;
      if (length === 0n || from + length > BigInt(b.length)) return bad();
      zero(Number(from), Number(from + length));
    }
    if (target) found.add(id);
    if (at > iloc.end) return bad();
  }
  for (const id of wiped) if (!found.has(id)) return bad();
  return b;
}

const SVG_COMMENT = /<!--(?:(?!-->)[\s\S])*-->/g;
const SVG_METADATA = /<metadata[\s>](?:(?!<\/metadata\s*>)[\s\S])*<\/metadata\s*>/gi;

function stripSvg(b: Uint8Array): Uint8Array {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(b);
  return new TextEncoder().encode(text.replace(SVG_COMMENT, '').replace(SVG_METADATA, ''));
}

/**
 * The same image without its metadata: EXIF, GPS, XMP, IPTC and text chunks are removed or zeroed.
 * Nothing is decoded; only the container is walked. A phone photo keeps its rotation, as a lone orientation tag.
 * Throws `InvalidImageError` for anything that cannot be walked safely; the original bytes are never returned in that case.
 */
export function stripImageMetadata(bytes: Uint8Array, mime: ImageMime): Uint8Array {
  switch (mime) {
    case 'image/jpeg':
      return stripJpeg(bytes);
    case 'image/png':
      return stripPng(bytes);
    case 'image/webp':
      return stripWebp(bytes);
    case 'image/avif':
      return stripAvif(bytes);
    case 'image/svg+xml':
      return stripSvg(bytes);
    default:
      return bad();
  }
}
