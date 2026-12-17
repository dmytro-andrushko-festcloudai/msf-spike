import { DICTIONARY } from '@msf/blocks';
import { SHOP_TEXTS } from '@msf/data';
import { SUPPORTED_LOCALES } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';

describe('the texts a new language starts with', () => {
  it('say the same as the dictionary where they say the same thing', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(`${SHOP_TEXTS[locale].notFoundHeading}.`, locale).toBe(DICTIONARY[locale].pageNotFound);
      expect(SHOP_TEXTS[locale].quantity, locale).toBe(DICTIONARY[locale].quantity);
      expect(SHOP_TEXTS[locale].addToCart, locale).toBe(DICTIONARY[locale].addToCart);
      expect(SHOP_TEXTS[locale].titles.cart, locale).toBe(DICTIONARY[locale].cart);
    }
  });
});
