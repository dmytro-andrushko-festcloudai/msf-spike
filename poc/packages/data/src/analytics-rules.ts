import { GA4_ID_RE, GTM_ID_RE, META_PIXEL_ID_RE, SEARCH_CONSOLE_CODE_RE, SEARCH_CONSOLE_TAG_RE } from '@msf/block-schema';

/** `value: null` means the field is cleared. */
export type IdResult = { ok: true; value: string | null } | { ok: false; error: string };

const GA4_ERROR = 'Google Analytics ID looks like G-ABC123XYZ0: it starts with G- and has 6 to 12 capital letters or digits';
const GTM_ERROR = 'Tag Manager ID looks like GTM-ABC1234: it starts with GTM- and has 6 to 8 capital letters or digits';
const PIXEL_ERROR = 'Meta Pixel ID is a number of 15 or 16 digits, like 123456789012345';
const SEARCH_CONSOLE_ERROR = 'Search Console verification is the code Google gives you, like abcDEF123_-xyz789, or the whole meta tag that contains it';

function parseId(input: unknown, pattern: RegExp, error: string): IdResult {
  if (typeof input !== 'string') return { ok: false, error };
  const value = input.trim();
  if (value === '') return { ok: true, value: null };
  return pattern.test(value) ? { ok: true, value } : { ok: false, error };
}

export const parseGa4 = (input: unknown): IdResult => parseId(input, GA4_ID_RE, GA4_ERROR);
export const parseGtm = (input: unknown): IdResult => parseId(input, GTM_ID_RE, GTM_ERROR);
export const parseMetaPixel = (input: unknown): IdResult => parseId(input, META_PIXEL_ID_RE, PIXEL_ERROR);

/** Takes the bare code or the whole tag and returns the code only. */
export function parseSearchConsole(input: unknown): IdResult {
  if (typeof input !== 'string') return { ok: false, error: SEARCH_CONSOLE_ERROR };
  const value = input.trim();
  if (value === '') return { ok: true, value: null };
  if (SEARCH_CONSOLE_CODE_RE.test(value)) return { ok: true, value };
  const code = SEARCH_CONSOLE_TAG_RE.exec(value)?.[1];
  return code === undefined ? { ok: false, error: SEARCH_CONSOLE_ERROR } : { ok: true, value: code };
}
