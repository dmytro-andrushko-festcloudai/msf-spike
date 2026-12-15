import { describe, expect, it } from 'vitest';
import { LOCALE_NAMES, MAX_SITE_LOCALES, SUPPORTED_LOCALES, isLocaleLikeSlug, isSiteLocale } from './locales';

describe('the languages a site can have', () => {
  it('are a closed list, each with a name people read', () => {
    expect([...SUPPORTED_LOCALES]).toEqual(['uk', 'en', 'pl']);
    for (const locale of SUPPORTED_LOCALES) expect(LOCALE_NAMES[locale].length).toBeGreaterThan(2);
    expect(MAX_SITE_LOCALES).toBe(5);
  });

  it('accept only a code from the list, never a value that merely looks like one', () => {
    expect(isSiteLocale('en')).toBe(true);
    for (const bad of ['de', 'EN', 'en-US', '', '__proto__', 'constructor', 'toString', 'en ', '../en', null, undefined, 1]) {
      expect(isSiteLocale(bad), String(bad)).toBe(false);
    }
  });

  it('keep a page address that looks like a language code from being a page', () => {
    for (const slug of ['en', 'uk', 'pl', 'de', 'en-us', 'pt-br']) expect(isLocaleLikeSlug(slug), slug).toBe(true);
    for (const slug of ['about', 'e', 'eng', 'en-us-x', 'a1', 'en1', 'home']) expect(isLocaleLikeSlug(slug), slug).toBe(false);
  });
});
