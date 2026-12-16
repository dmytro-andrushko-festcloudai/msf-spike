import { z } from 'zod';
import { MAX_HREF_LENGTH } from './href';
import { STOCK_URLS } from './stock-media';

export const MEDIA_URL_MESSAGE = 'Choose an image from the media library';

const SEGMENT = '[A-Za-z0-9_-]{1,64}';
// <tenant>/websites/<site>/<file> or <tenant>/library/<file>, the shape of a storage key of the media library.
const KEY = `${SEGMENT}/(?:websites/${SEGMENT}|library)/[A-Za-z0-9-]{1,64}\\.(?:jpg|png|webp|avif|svg)`;
const LIBRARY = new RegExp(`^/media/${KEY}$`);
// Pictures that ship with the storefront (the placeholders of sections); tenants cannot upload into this folder.
const BUILT_IN = /^\/block-assets\/[a-z0-9][a-z0-9-]{0,63}\.(?:svg|png|webp|jpg)$/;
// Shared pictures of the platform: only the addresses of the closed list in `stock-media.ts`.
const STOCK_SHAPE = /^\/stock\/[a-z0-9][a-z0-9-]{0,63}\.svg$/;
const HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

// The shape alone, for the JSON Schema an agent reads; `isMediaUrl` adds the host list.
const PATTERN = new RegExp(`^(?:/media/${KEY}|/block-assets/[a-z0-9][a-z0-9-]{0,63}\\.(?:svg|png|webp|jpg)|/stock/[a-z0-9][a-z0-9-]{0,63}\\.svg|https://[a-z0-9.-]{3,253}/media/${KEY})$`);

/** Hosts that serve the library besides the site itself (a CDN); none by default. */
export function mediaHosts(): readonly string[] {
  const raw = typeof process === 'undefined' ? undefined : process.env?.MEDIA_HOSTS;
  return (raw ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter((host) => HOST.test(host));
}

export function isMediaUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_HREF_LENGTH) return false;
  if (value.startsWith('/')) return LIBRARY.test(value) || BUILT_IN.test(value) || (STOCK_SHAPE.test(value) && STOCK_URLS.has(value));
  if (!value.startsWith('https://')) return false;
  const slash = value.indexOf('/', 'https://'.length);
  if (slash < 0) return false;
  return mediaHosts().includes(value.slice('https://'.length, slash)) && LIBRARY.test(value.slice(slash));
}

/** The address of a picture of the media library. The renderer composes `url("...")` from it, so no character that could end the string is ever accepted. */
export const MediaUrl = z
  .string()
  .regex(PATTERN, { message: MEDIA_URL_MESSAGE })
  .refine(isMediaUrl, { message: MEDIA_URL_MESSAGE })
  .describe('Image from the media library: a path "/media/<tenant>/websites/<site>/<file>.png" (jpg, webp, avif, svg), a built-in "/block-assets/<name>.svg" or a shared picture "/stock/<name>.svg" from the list in the picker; pick it in the editor, never type an address');

export const MediaId = z
  .string()
  .regex(/^[A-Za-z0-9-]{1,64}$/, { message: MEDIA_URL_MESSAGE })
  .describe('Id of the file in the media library; set by the picker');

/** One place for what a file may be: the size is the only limit, pixels are read from the header and never limited. */
export const MEDIA_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/svg+xml'],
} as const;

export const MEDIA_MESSAGES = {
  type: 'This file type is not supported. Use JPG, PNG, WebP, AVIF or SVG up to 5 MB',
  tooLarge: 'This file is too large. Use a file up to 5 MB',
  empty: 'This file is empty',
} as const;

const ORIGIN = /^https?:\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?(?::\d{1,5})?$/;

/**
 * Where the editor of another site draws the pictures: the page keeps `/media/...` and `/block-assets/...`, which only the
 * storefront serves, so a host on another origin names that origin. A base that is not a plain origin is ignored.
 */
export function withMediaBase(path: string, base: string | undefined): string {
  if (!base || !ORIGIN.test(base)) return path;
  return path.startsWith('/media/') || path.startsWith('/block-assets/') || path.startsWith('/stock/') ? `${base}${path}` : path;
}
