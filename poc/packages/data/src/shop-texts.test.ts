import { SUPPORTED_LOCALES } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { SHOP_TEXTS, shopTextsOf } from './shop-texts';

describe('the texts of the system pages', () => {
  it('exist in every language of the closed list, with every key of English', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(Object.keys(SHOP_TEXTS[locale]).sort(), locale).toEqual(Object.keys(SHOP_TEXTS.en).sort());
      expect(Object.keys(SHOP_TEXTS[locale].titles).sort(), locale).toEqual(Object.keys(SHOP_TEXTS.en.titles).sort());
      for (const value of Object.values(SHOP_TEXTS[locale].titles)) expect(value.length).toBeGreaterThan(0);
    }
  });

  it('fall back to English for a language outside the list, and for a key that names a prototype member', () => {
    expect(shopTextsOf('de')).toBe(SHOP_TEXTS.en);
    expect(shopTextsOf('__proto__')).toBe(SHOP_TEXTS.en);
    expect(shopTextsOf('constructor')).toBe(SHOP_TEXTS.en);
  });
});
