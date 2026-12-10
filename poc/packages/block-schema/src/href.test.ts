import { describe, expect, it } from 'vitest';
import { Href, isSafeHrefValue } from './href';

const ACCEPT = [
  '/',
  '/catalog',
  '/a/b?x=1&y=2#frag',
  '/%09/evil.com',
  '/a%20b',
  '/шлях', // uk-input
  'https://example.com',
  'https://example.com/a?b=c',
  'https://evil.com@good.com',
  'https://user:pw@good.com/x',
  'https://user@host.example:8443/x',
  'https://example.com:65535/x',
  'https://[::1]:8080/x',
  'https://[::1]/x',
  '/a/b?x=1#y',
  'https://example.com/path?q=1',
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
  ['LRM', '/a\u200Eb'],
  ['RLM', '/a\u200Fb'],
  ['ALM', '/a\u061Cb'],
  ['LRE', '/a\u202Ab'],
  ['RLE', '/a\u202Bb'],
  ['PDF', '/a\u202Cb'],
  ['LRO', '/a\u202Db'],
  ['RLO', '/a\u202Eb'],
  ['LRI', '/a\u2066b'],
  ['RLI', '/a\u2067b'],
  ['FSI', '/a\u2068b'],
  ['PDI', '/a\u2069b'],
  ['CGJ', '/a\u034Fb'],
  ['Hangul choseong filler', '/a\u115Fb'],
  ['Hangul filler 3164', '/a\u3164b'],
  ['halfwidth Hangul filler', '/a\uFFA0b'],
  ['word joiner', '/a\u2060b'],
  ['function application', '/a\u2061b'],
  ['invisible times', '/a\u2062b'],
  ['invisible separator', '/a\u2063b'],
  ['invisible plus', '/a\u2064b'],
  ['language tag', '/a\u{E0001}b'],
  ['tag space', '/a\u{E0020}b'],
  ['tag cancel', '/a\u{E007F}b'],
  ['invisible U+0080', '/a\u0080b'],
  ['invisible U+0085', '/a\u0085b'],
  ['invisible U+009F', '/a\u009Fb'],
  ['invisible U+180B', '/a\u180Bb'],
  ['invisible U+180C', '/a\u180Cb'],
  ['invisible U+180D', '/a\u180Db'],
  ['invisible U+17B4', '/a\u17B4b'],
  ['invisible U+17B5', '/a\u17B5b'],
  ['invisible U+2065', '/a\u2065b'],
  ['invisible U+206A', '/a\u206Ab'],
  ['invisible U+206F', '/a\u206Fb'],
  ['invisible U+FE00', '/a\uFE00b'],
  ['invisible U+FE0F', '/a\uFE0Fb'],
  ['invisible in https', 'https://example.com/a\u202Eb'],
  ['backslash in path', '/a\\b'],
  ['backslash in query', '/a?x=\\y'],
  ['backslash in https path', 'https://example.com/a\\b'],
  ['backslash in https host', 'https://example.com\\@evil.com'],
  ['port not numeric', 'https://example.com:abc/x'],
  ['port empty', 'https://example.com:/x'],
  ['port too long', 'https://example.com:123456/x'],
  ['port above 65535', 'https://example.com:65536/x'],
  ['port zero-padded above range', 'https://example.com:99999'],
  ['unclosed bracket host', 'https://[::1/x'],
  ['unclosed bracket with port', 'https://[::1:80/x'],
  ['bad port after bracket', 'https://[::1]:x/x'],
  ['junk after bracket', 'https://[::1]x/x'],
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
