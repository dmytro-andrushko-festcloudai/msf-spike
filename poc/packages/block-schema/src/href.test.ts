import { describe, expect, it } from 'vitest';
import { Href, isSafeHrefValue } from './href';

const ACCEPT = [
  '/',
  '/catalog',
  '/a/b?x=1&y=2#frag',
  '/%09/evil.com',
  '/a%20b',
  '/шлях',
  'https://example.com',
  'https://example.com/a?b=c',
  'https://evil.com@good.com',
  'https://user:pw@good.com/x',
  '/' + 'a'.repeat(1999),
];

const REJECT: [string, string][] = [
  ['tab after slash', '/\t/evil.com/x.png'],
  ['tab then host', '/\t/evil.example'],
  ['newline after slash', '/\n/evil.example'],
  ['CR after slash', '/\r/evil.example'],
  ['tab inside path', '/a\tb'],
  ['trailing newline', '/a\n'],
  ['NUL', '/a\u0000b'],
  ['DEL', '/a\u007fb'],
  ['NBSP', '/ /evil.com'],
  ['space after slash', '/ /evil.com'],
  ['space in path', '/a b'],
  ['line separator', '/a b'],
  ['paragraph separator', '/a b'],
  ['BOM', '/﻿/evil.com'],
  ['zero width space', '/​/evil.com'],
  ['zero width non-joiner', '/a‌b'],
  ['zero width joiner', '/a‍b'],
  ['backslash', '/\\evil.com'],
  ['double slash', '//evil.com'],
  ['https with space', 'https://exa mple.com'],
  ['https with tab', 'https://example.com/\t'],
  ['https with newline in path', 'https://example.com/a\nb'],
  ['https with NBSP', 'https://example.com/ '],
  ['https without host', 'https://'],
  ['https with only path', 'https:///path'],
  ['https with empty host after userinfo', 'https://user@'],
  ['too long', '/' + 'a'.repeat(2000)],
  ['too long https', 'https://e.com/' + 'a'.repeat(2000)],
  ['javascript', 'javascript:alert(1)'],
  ['http', 'http://example.com'],
  ['data', 'data:text/html,x'],
  ['relative', 'catalog'],
  ['empty', ''],
];

describe('isSafeHrefValue', () => {
  it.each(ACCEPT)('accepts %s', (v) => {
    expect(isSafeHrefValue(v)).toBe(true);
    expect(Href.safeParse(v).success).toBe(true);
  });

  it.each(REJECT)('rejects %s', (_name, v) => {
    expect(isSafeHrefValue(v)).toBe(false);
    expect(Href.safeParse(v).success).toBe(false);
  });

  it('rejects non-strings and undefined', () => {
    expect(isSafeHrefValue(undefined)).toBe(false);
    expect(isSafeHrefValue(null)).toBe(false);
    expect(isSafeHrefValue(5)).toBe(false);
  });
});
