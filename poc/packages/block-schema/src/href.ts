import { z } from 'zod';

export const MAX_HREF_LENGTH = 2000;

// Browsers strip tab, CR and LF inside URLs, so "/<TAB>/host" resolves as "//host"; other invisible characters are rejected for the same class of tricks.
const FORBIDDEN =
  /[\u0000-\u001f\u007f-\u009f\s\u00ad\u034f\u061c\u115f\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2065-\u2069\u206a-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0001}\u{e0020}-\u{e007f}\\]/u;

const ANCHOR = /^#[A-Za-z0-9_-]{1,64}$/;

// Shared by the schema and by the render-time guard in @msf/blocks so the two cannot drift apart.
export function isSafeHrefValue(href: unknown): href is string {
  if (typeof href !== 'string' || href.length === 0 || href.length > MAX_HREF_LENGTH) return false;
  if (FORBIDDEN.test(href)) return false;
  if (href.startsWith('#')) return ANCHOR.test(href);
  if (href.startsWith('/')) return href[1] !== '/';
  if (!href.startsWith('https://')) return false;
  const authority = href.slice('https://'.length).split(/[/?#]/, 1)[0]!;
  return isValidHostPort(authority.slice(authority.lastIndexOf('@') + 1));
}

/** `https://user@host`: the schema of the header and the footer refuses it, and so does their render, because the part before the `@` is a classic way to disguise the real host. */
export const hasUserInfo = (value: string) => value.startsWith('https://') && value.slice('https://'.length).split(/[/?#]/, 1)[0]!.includes('@');

function isValidHostPort(hostPort: string): boolean {
  let host: string;
  let port: string | undefined;
  if (hostPort.startsWith('[')) {
    const close = hostPort.indexOf(']');
    if (close < 0) return false;
    host = hostPort.slice(0, close + 1);
    const rest = hostPort.slice(close + 1);
    if (rest !== '' && !rest.startsWith(':')) return false;
    if (rest !== '') port = rest.slice(1);
  } else {
    const colon = hostPort.indexOf(':');
    host = colon < 0 ? hostPort : hostPort.slice(0, colon);
    if (colon >= 0) port = hostPort.slice(colon + 1);
  }
  if (host.length === 0 || host === '[]') return false;
  return port === undefined || (/^\d{1,5}$/.test(port) && Number(port) <= 65535);
}

export const Href = z
  .string()
  .max(MAX_HREF_LENGTH, { message: `Link is longer than ${MAX_HREF_LENGTH} characters` })
  .regex(/^(\/(?![\/\\])|https:\/\/)/, { message: 'Link must start with "/" or "https://"' })
  .refine(isSafeHrefValue, { message: 'Link contains spaces, control characters or an empty host' })
  .describe('Link: either relative, starting with a single "/" (not "//" and not "/\\"), or absolute with "https://"; no spaces or control characters');

export const AnchorHref = z
  .string()
  .regex(ANCHOR, { message: 'Block link: "#" and the block id, using letters, digits, "_" and "-"' })
  .describe('Link to a block on the same page: "#" and the id of the block');
