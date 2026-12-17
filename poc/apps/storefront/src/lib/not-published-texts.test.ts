import { SUPPORTED_LOCALES } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { NOT_PUBLISHED_TEXTS, notPublishedTextsOf } from './not-published-texts';

describe('the texts of the not published page', () => {
  it('exist for every language, none empty, and are translated', () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const text of Object.values(NOT_PUBLISHED_TEXTS[locale])) expect(text.trim(), locale).not.toBe('');
    }
    expect(NOT_PUBLISHED_TEXTS.uk.title).not.toBe(NOT_PUBLISHED_TEXTS.en.title);
    expect(NOT_PUBLISHED_TEXTS.pl.title).not.toBe(NOT_PUBLISHED_TEXTS.en.title);
  });

  it('read an unknown language, or one that is no own key, as English', () => {
    for (const locale of ['de', '', '__proto__', 'toString']) expect(notPublishedTextsOf(locale), locale).toBe(NOT_PUBLISHED_TEXTS.en);
  });
});
