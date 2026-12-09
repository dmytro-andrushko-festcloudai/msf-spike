import { z } from 'zod';

export const MAX_HREF_LENGTH = 2000;

// Browsers strip tab, CR and LF inside URLs, so "/<TAB>/host" resolves as "//host"; other invisible characters are rejected for the same class of tricks.
const FORBIDDEN = /[\u0000-\u001f\u007f\s­᠎​-‍⁠﻿]/;

// Shared by the schema and by the render-time guard in @poc/blocks so the two cannot drift apart.
export function isSafeHrefValue(href: unknown): href is string {
  if (typeof href !== 'string' || href.length === 0 || href.length > MAX_HREF_LENGTH) return false;
  if (FORBIDDEN.test(href)) return false;
  if (href.startsWith('/')) return href[1] !== '/' && href[1] !== '\\';
  if (!href.startsWith('https://')) return false;
  const authority = href.slice('https://'.length).split(/[/?#]/, 1)[0]!;
  return authority.slice(authority.lastIndexOf('@') + 1).length > 0;
}

export const Href = z
  .string()
  .max(MAX_HREF_LENGTH, { message: `Посилання довше за ${MAX_HREF_LENGTH} символів` })
  .regex(/^(\/(?![\/\\])|https:\/\/)/, { message: 'Посилання має починатися з "/" або "https://"' })
  .refine(isSafeHrefValue, { message: 'Посилання містить пробіли, керівні символи або порожній хост' })
  .describe('Посилання: лише відносне, що починається з одного "/" (не "//" і не "/\\"), або абсолютне з "https://"; без пробілів і керівних символів');
