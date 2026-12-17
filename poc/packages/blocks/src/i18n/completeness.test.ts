import { SUPPORTED_LOCALES } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { DICTIONARY } from './dictionary';
import { t } from './t';

const keys = Object.keys(DICTIONARY.en).sort();

describe('the dictionaries', () => {
  it('have a dictionary for every language of the closed list', () => {
    for (const locale of SUPPORTED_LOCALES) expect(Object.hasOwn(DICTIONARY, locale), locale).toBe(true);
  });

  it('have every key of English, and no key English lacks', () => {
    for (const locale of SUPPORTED_LOCALES) expect(Object.keys(DICTIONARY[locale]!).sort(), locale).toEqual(keys);
  });

  it('keep the placeholders of English in every text', () => {
    const slots = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const locale of SUPPORTED_LOCALES) {
      for (const key of keys as (keyof typeof DICTIONARY.en)[]) expect(slots(DICTIONARY[locale]![key]!), `${locale}.${key}`).toEqual(slots(DICTIONARY.en[key]));
    }
  });

  it('give a translated text, not the English one, for the visible words', () => {
    expect(t('addToCart', 'uk')).not.toBe(t('addToCart', 'en'));
    expect(t('addToCart', 'pl')).not.toBe(t('addToCart', 'en'));
  });

  it('translate the words of the cart page', () => {
    for (const key of ['myCart', 'continueShopping', 'cartEmptyHint', 'orderTotal', 'itemsLabel', 'pieces', 'toPay', 'removeItem', 'increaseQuantity', 'decreaseQuantity'] as const) {
      expect(t(key, 'uk'), key).not.toBe(t(key, 'en'));
      expect(t(key, 'pl'), key).not.toBe(t(key, 'en'));
    }
  });

  it('translate the words of the checkout page and the order confirmation', () => {
    for (const key of ['cartCrumb', 'myOrder', 'yourDetails', 'acceptTerms', 'termsLink', 'privacyLink', 'thankYou', 'orderReceived', 'backHome'] as const) {
      expect(t(key, 'uk'), key).not.toBe(t(key, 'en'));
      expect(t(key, 'pl'), key).not.toBe(t(key, 'en'));
    }
  });

  it('translate the consent banner', () => {
    for (const key of ['consentTitle', 'consentText', 'accept', 'decline', 'cookieSettings'] as const) {
      expect(DICTIONARY.en[key], key).toBeTruthy();
      expect(t(key, 'uk'), key).not.toBe(t(key, 'en'));
      expect(t(key, 'pl'), key).not.toBe(t(key, 'en'));
    }
  });
});
