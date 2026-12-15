import { describe, expect, it } from 'vitest';
import { analyticsPlan } from './analytics';

const SEO = { titleTemplate: '', description: '' };

describe('analyticsPlan', () => {
  it('is empty without settings or without analytics', () => {
    expect(analyticsPlan(undefined)).toEqual({});
    expect(analyticsPlan(null)).toEqual({});
    expect(analyticsPlan({ seo: SEO })).toEqual({});
    expect(analyticsPlan({ seo: SEO, analytics: {} })).toEqual({});
  });

  it('keeps the three ids that are of the right form', () => {
    expect(analyticsPlan({ seo: SEO, analytics: { ga4Id: 'G-ABC123XYZ', gtmId: 'GTM-ABC1234', metaPixelId: '123456789012345' } })).toEqual({
      ga4Id: 'G-ABC123XYZ',
      gtmId: 'GTM-ABC1234',
      metaPixelId: '123456789012345',
    });
  });

  it('works with one id alone', () => {
    expect(analyticsPlan({ seo: SEO, analytics: { metaPixelId: '1234567890123456' } })).toEqual({ metaPixelId: '1234567890123456' });
  });

  it('ignores the Search Console code, which is not tracking', () => {
    expect(analyticsPlan({ seo: SEO, analytics: { searchConsole: 'abcDEF123_-xyz789' } })).toEqual({});
  });

  it.each([
    ['ga4Id', 'g-abc123xyz'],
    ['ga4Id', 'G-ABC123XYZ '],
    ['ga4Id', 'G-ABC"><script>'],
    ['ga4Id', 'G-ABC\n123XYZ'],
    ['ga4Id', 'G-\u0410\u0412\u0421123XYZ'],
    ['gtmId', 'GTM-ABC'],
    ['gtmId', 'GTM-ABC1234;alert(1)'],
    ['metaPixelId', '12345'],
    ['metaPixelId', '12345678901234x'],
    ['metaPixelId', 'javascript:alert(1)'],
    ['ga4Id', 42],
    ['ga4Id', { toString: () => 'G-ABC123XYZ' }],
    ['ga4Id', ['G-ABC123XYZ']],
  ])('drops %s = %j that a hand edited state could hold', (key, value) => {
    expect(analyticsPlan({ seo: SEO, analytics: { [key]: value } } as never)).toEqual({});
  });

  it('keeps the good ids next to a bad one', () => {
    expect(analyticsPlan({ seo: SEO, analytics: { ga4Id: 'nope', gtmId: 'GTM-ABC1234' } } as never)).toEqual({ gtmId: 'GTM-ABC1234' });
  });
});
