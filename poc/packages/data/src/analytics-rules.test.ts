import { describe, expect, it } from 'vitest';
import { parseGa4, parseGtm, parseMetaPixel, parseSearchConsole } from './analytics-rules';

const ok = (value: string | null) => ({ ok: true, value });

describe('Google Analytics ID', () => {
  it.each([
    ['G-ABC123XYZ0', 'G-ABC123XYZ0'],
    ['  G-ABC123  ', 'G-ABC123'],
    ['G-ABCDEFGHIJKL', 'G-ABCDEFGHIJKL'],
    ['', null],
    ['   ', null],
  ])('accepts %j', (input, value) => expect(parseGa4(input)).toEqual(ok(value)));

  it.each(['g-abc123xyz0', 'G-abc', 'G-ABC12', 'G-ABC 123XYZ', 'G-ABCDEFGHIJKLM', 'G-ABC123";alert(1)', 'G-ABC123\nXYZ', '<script>', 'G-АВС123XYZ0', 5, null, undefined, {}, []])( // uk-input: a Cyrillic look-alike of Latin letters
    'rejects %j with the shape it should have',
    (input) => {
      const r = parseGa4(input);
      expect(r.ok).toBe(false);
      expect(r.ok ? '' : r.error).toContain('looks like G-ABC123XYZ0');
    },
  );
});

describe('Tag Manager ID', () => {
  it.each([
    ['GTM-5KM2P8Q', 'GTM-5KM2P8Q'],
    ['GTM-ABC123', 'GTM-ABC123'],
    ['', null],
  ])('accepts %j', (input, value) => expect(parseGtm(input)).toEqual(ok(value)));

  it('says how a Tag Manager ID looks when it does not fit', () => {
    const r = parseGtm('GTM-5k');
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toMatch(/^Tag Manager ID looks like GTM-ABC1234/);
  });

  it.each(['gtm-5km2p8q', 'GTM-ABCDE', 'GTM-ABCDEFGHI', 'GTM-ABC 123', 'GTM-ABC123;', 'G-ABC123XYZ0', "GTM-ABC123'", 7])('rejects %j', (input) =>
    expect(parseGtm(input).ok).toBe(false),
  );
});

describe('Meta Pixel ID', () => {
  it.each([
    ['1'.repeat(15), '1'.repeat(15)],
    ['1234567890123456', '1234567890123456'],
    ['', null],
  ])('accepts %j', (input, value) => expect(parseMetaPixel(input)).toEqual(ok(value)));

  it.each(['1'.repeat(14), '1'.repeat(17), '12345678901234a', '123 45678901234', '١٢٣٤٥٦٧٨٩٠١٢٣٤٥', 123456789012345, null])('rejects %j', (input) => {
    const r = parseMetaPixel(input);
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toContain('15 or 16 digits');
  });
});

describe('Search Console verification', () => {
  const tag = (code: string) => `<meta name="google-site-verification" content="${code}">`;
  const CODE = 'abcDEF123_-xyz789';

  it.each([
    [CODE, CODE],
    [`  ${CODE}  `, CODE],
    [tag(CODE), CODE],
    [`${tag(CODE).slice(0, -1)} />`, CODE],
    [`  ${tag(CODE)}\n`, CODE],
    ['', null],
  ])('accepts %j and stores the code only', (input, value) => expect(parseSearchConsole(input)).toEqual(ok(value)));

  it.each([
    ['a short code', 'abc'],
    ['spaces inside the code', 'abc def ghi jkl'],
    ['a long code', 'a'.repeat(101)],
    ['another meta name', `<meta name="robots" content="${CODE}">`],
    ['a second content attribute', `<meta name="google-site-verification" content="${CODE}" content="${CODE}">`],
    ['an extra attribute', `<meta name="google-site-verification" content="${CODE}" onload="x()">`],
    ['an attribute before the name', `<meta http-equiv="x" name="google-site-verification" content="${CODE}">`],
    ['two tags', tag(CODE) + tag(CODE)],
    ['a script', '<script>alert(1)</script>'],
    ['a script around the tag', `<script></script>${tag(CODE)}`],
    ['javascript in content', tag('javascript:alert(1)')],
    ['a quote in content', tag(`${CODE}"x`)],
    ['single quotes', `<meta name='google-site-verification' content='${CODE}'>`],
    ['a non-string', 5],
  ])('rejects %s', (_n, input) => {
    const r = parseSearchConsole(input);
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toContain('Search Console');
  });
});
