import { createHmac, timingSafeEqual } from 'node:crypto';
import { MEDIA_LIMITS, MEDIA_MESSAGES } from '@msf/block-schema';
import { ForbiddenError } from './errors';

export { GoneError as UploadGoneError } from './errors';
import { GoneError } from './errors';

export type ImageMime = (typeof MEDIA_LIMITS.mimeTypes)[number];

export const MEDIA_EXTENSIONS: Record<ImageMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

export { MEDIA_LIMITS, MEDIA_MESSAGES };

export interface MediaAsset {
  id: string;
  tenantId: string;
  /** `null`: a file of the whole tenant, not tied to one site. */
  websiteId: string | null;
  storageKey: string;
  /** A cleaned copy of the name the person gave the file; it is a label only and never part of a path. */
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  checksum?: string;
  status: 'PENDING' | 'READY' | 'FAILED';
  /** Why a file FAILED, in words for the person who uploaded it. */
  reason?: string;
  alt?: string;
  createdDate: string;
}

export interface UploadRequest {
  tenantId: string;
  websiteId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface UploadTicket {
  assetId: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
}

/** Where a tenant's images live. The local driver keeps files in a folder; a cloud driver keeps them in a bucket behind the same calls. */
export interface MediaStorage {
  createUpload(input: UploadRequest): Promise<UploadTicket>;
  /** Checks the type by the bytes, the size and the sizes of the picture, then makes the file READY or FAILED with a reason. */
  complete(assetId: string, tenantId: string): Promise<MediaAsset>;
  get(tenantId: string, assetId: string): Promise<MediaAsset>;
  /** Finished files of one site (or of the tenant with `null`), newest first; `query` matches the file name. */
  list(tenantId: string, websiteId: string | null, query?: string): Promise<MediaAsset[]>;
  publicUrl(asset: MediaAsset): string;
  remove(assetId: string, tenantId: string): Promise<void>;
  /** The file behind a public address, or `null` for any key that is not a finished file. */
  readByKey(key: string): Promise<{ asset: MediaAsset; bytes: Uint8Array } | null>;
}

export interface SniffedImage {
  mime: ImageMime;
  width: number;
  height: number;
}

const MAX_DIMENSION = 2 ** 31 - 1;
const ascii = (b: Uint8Array, at: number, text: string) => text.length + at <= b.length && [...text].every((c, i) => b[at + i] === c.charCodeAt(0));
const u32be = (b: Uint8Array, at: number) => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
const u32le = (b: Uint8Array, at: number) => ((b[at + 3]! << 24) | (b[at + 2]! << 16) | (b[at + 1]! << 8) | b[at]!) >>> 0;
const u16le = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8);
const u24le = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16);

function sized(mime: ImageMime, width: number, height: number): SniffedImage | undefined {
  return width >= 1 && height >= 1 && width <= MAX_DIMENSION && height <= MAX_DIMENSION ? { mime, width, height } : undefined;
}

function sniffPng(b: Uint8Array) {
  if (b.length < 24 || !PNG_SIGNATURE.every((v, i) => b[i] === v) || !ascii(b, 12, 'IHDR')) return undefined;
  return sized('image/png', u32be(b, 16), u32be(b, 20));
}
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function sniffJpeg(b: Uint8Array) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return undefined;
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return undefined;
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (i + 9 > b.length) return undefined;
      return sized('image/jpeg', (b[i + 7]! << 8) | b[i + 8]!, (b[i + 5]! << 8) | b[i + 6]!);
    }
    if (marker === 0xda || marker === 0xd9) return undefined;
    const length = (b[i + 2]! << 8) | b[i + 3]!;
    if (length < 2) return undefined;
    i += 2 + length;
  }
  return undefined;
}

function sniffWebp(b: Uint8Array) {
  if (b.length < 25 || !ascii(b, 0, 'RIFF') || !ascii(b, 8, 'WEBP')) return undefined;
  if (ascii(b, 12, 'VP8 ')) {
    if (b.length < 30 || b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return undefined;
    return sized('image/webp', u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff);
  }
  if (ascii(b, 12, 'VP8L')) {
    if (b[20] !== 0x2f) return undefined;
    const bits = u32le(b, 21);
    return sized('image/webp', (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
  }
  if (ascii(b, 12, 'VP8X') && b.length >= 30) return sized('image/webp', u24le(b, 24) + 1, u24le(b, 27) + 1);
  return undefined;
}

const AVIF_BRANDS = new Set(['avif', 'avis']);
const AVIF_SCAN = 65536;

function sniffAvif(b: Uint8Array) {
  if (b.length < 32 || !ascii(b, 4, 'ftyp')) return undefined;
  const brand = (at: number) => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
  const ftypEnd = Math.min(u32be(b, 0), b.length);
  const brands = [brand(8)];
  for (let at = 16; at + 4 <= ftypEnd; at += 4) brands.push(brand(at));
  if (!brands.some((x) => AVIF_BRANDS.has(x))) return undefined;
  const limit = Math.min(b.length - 16, AVIF_SCAN);
  for (let i = 12; i <= limit; i++) {
    if (ascii(b, i, 'ispe') && u32be(b, i - 4) === 20) return sized('image/avif', u32be(b, i + 8), u32be(b, i + 12));
  }
  return undefined;
}

const SVG_PROLOG = /^(?:\s*<\?xml\s[^>]*\?>)?(?:\s*<!DOCTYPE[^>[]*>)?(?:\s*<!--(?:(?!-->)[\s\S])*-->)*\s*<svg(?=[\s>/])/;
const SVG_CLOSED = /<\/svg\s*>\s*$/;

function svgLength(tag: string, name: string): number | undefined {
  const m = new RegExp(`\\s${name}\\s*=\\s*["']\\s*([0-9.]+)\\s*(?:px)?\\s*["']`).exec(tag);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= MAX_DIMENSION ? Math.round(n) : undefined;
}

// TODO(svg): only the shape is checked, scripts and external references are not removed yet; see docs/todo.md "Sanitise uploaded SVG".
function sniffSvg(b: Uint8Array): SniffedImage | undefined {
  // Strict UTF-8 without a byte order mark: a UTF-16 or BOM-prefixed file could hide its content from this check.
  if (b.length < 6 || b.length > MEDIA_LIMITS.maxBytes || b.includes(0)) return undefined;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    return undefined;
  }
  if (text.charCodeAt(0) === 0xfeff || !SVG_PROLOG.test(text)) return undefined;
  if (/<!DOCTYPE[^>]*\[|<!ENTITY/i.test(text)) return undefined;
  const head = SVG_PROLOG.exec(text)![0].length;
  const open = /^((?:"[^"]*"|'[^']*'|[^>"'])*)>/.exec(text.slice(head, head + 65536));
  if (!open) return undefined;
  const tag = open[1] ?? '';
  const selfClosing = tag.trimEnd().endsWith('/') && text.slice(head + open[0].length).trim() === '';
  if (!selfClosing && !SVG_CLOSED.test(text)) return undefined;
  const viewBox = /\sviewBox\s*=\s*["']\s*[-0-9.eE]+[\s,]+[-0-9.eE]+[\s,]+([0-9.]+)[\s,]+([0-9.]+)\s*["']/.exec(tag);
  const vw = viewBox ? Number(viewBox[1]) : NaN;
  const vh = viewBox ? Number(viewBox[2]) : NaN;
  const width = svgLength(tag, 'width') ?? (vw >= 1 ? Math.round(vw) : 300);
  const height = svgLength(tag, 'height') ?? (vh >= 1 ? Math.round(vh) : 150);
  return sized('image/svg+xml', width, height);
}

/** The type and size of an image by its first bytes; `undefined` for anything else. Nothing is decoded, so a huge picture costs no more than a small one. */
export function sniffImage(bytes: Uint8Array): SniffedImage | undefined {
  return sniffPng(bytes) ?? sniffJpeg(bytes) ?? sniffWebp(bytes) ?? sniffAvif(bytes) ?? sniffSvg(bytes);
}

export interface UploadClaims {
  assetId: string;
  maxBytes: number;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

const MIN_SECRET = 16;
const macOf = (secret: string, payload: string) => createHmac('sha256', secret).update(payload).digest('base64url');

export function signUploadToken(secret: string, { assetId, maxBytes, expiresAt }: UploadClaims): string {
  if (secret.length < MIN_SECRET) throw new Error(`The media signing secret needs at least ${MIN_SECRET} characters`);
  const payload = `${assetId}.${maxBytes}.${expiresAt}`;
  return `${payload}.${macOf(secret, payload)}`;
}

/** The claims of a token that was signed with `secret` and has not expired; a changed token is forbidden, an old one is gone. */
export function verifyUploadToken(secret: string, token: string, now: number): UploadClaims {
  const refused = () => new ForbiddenError('This upload link is not valid');
  const parts = token.split('.');
  if (secret.length < MIN_SECRET || parts.length !== 4) throw refused();
  const [assetId, maxBytes, expiresAt, mac] = parts as [string, string, string, string];
  if (!/^[A-Za-z0-9-]{1,64}$/.test(assetId) || !/^\d{1,10}$/.test(maxBytes) || !/^\d{1,15}$/.test(expiresAt)) throw refused();
  const expected = Buffer.from(macOf(secret, `${assetId}.${maxBytes}.${expiresAt}`));
  const given = Buffer.from(mac);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw refused();
  if (now > Number(expiresAt)) throw new GoneError('This upload link has expired. Choose the file again');
  return { assetId, maxBytes: Number(maxBytes), expiresAt: Number(expiresAt) };
}
