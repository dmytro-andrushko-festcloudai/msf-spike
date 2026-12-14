import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DICTIONARY } from './dictionary';
import { t, translate } from './t';

describe('t', () => {
  it('gives the English text without a locale', () => {
    expect(t('addToCart')).toBe('Add to cart');
    expect(t('outOfStock')).toBe('Out of stock');
  });

  it('gives a non-empty text for every key', () => {
    for (const key of Object.keys(DICTIONARY.en) as (keyof typeof DICTIONARY.en)[]) expect(t(key).length, key).toBeGreaterThan(0);
  });

  it('falls back to English for a language that has no dictionary yet', () => {
    expect(t('addToCart', 'uk')).toBe('Add to cart');
    expect(t('addToCart', 'xx-YY')).toBe('Add to cart');
  });

  it('does not trust the locale to name a dictionary entry of its own', () => {
    for (const locale of ['__proto__', 'constructor', 'toString', '']) expect(t('addToCart', locale)).toBe('Add to cart');
  });
});

describe('translate', () => {
  const dictionary = {
    en: { addToCart: 'Add to cart', outOfStock: 'Out of stock' },
    uk: { addToCart: 'Add to cart (uk)' },
    'uk-UA': {},
  } as never;

  it('uses the language of the locale, then English', () => {
    expect(translate(dictionary, 'addToCart', 'uk')).toBe('Add to cart (uk)');
    expect(translate(dictionary, 'outOfStock', 'uk')).toBe('Out of stock');
  });

  it('uses the language before the region when the region has no entry', () => {
    expect(translate(dictionary, 'addToCart', 'uk-UA')).toBe('Add to cart (uk)');
    expect(translate(dictionary, 'addToCart', 'uk-PL')).toBe('Add to cart (uk)');
  });

  it('never gives back the key itself', () => {
    expect(translate(dictionary, 'nope' as never, 'uk')).toBe('');
  });
});

// A visitor-facing text written in a component cannot be translated: it has to come from the dictionary.
describe('visitor-facing text', () => {
  const SRC = join(new URL('..', import.meta.url).pathname);
  // The editor panel is English only, and section templates are content the owner edits.
  const SKIPPED_DIRS = new Set(['i18n', 'editor', 'sections']);

  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const path = join(dir, e.name);
      if (e.isDirectory()) return SKIPPED_DIRS.has(e.name) ? [] : sources(path);
      return /\.(ts|tsx)$/.test(e.name) && !/\.(test|spec)\.|block-previews/.test(e.name) ? [path] : [];
    });
  }

  it('is not written as a literal anywhere outside the dictionary', () => {
    const texts = Object.values(DICTIONARY.en);
    const offenders: string[] = [];
    for (const file of sources(SRC)) {
      const code = readFileSync(file, 'utf8');
      for (const text of texts) {
        const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`['"\`]${escaped}['"\`]|>\\s*${escaped}\\s*<`).test(code)) offenders.push(`${file.slice(SRC.length)}: ${text}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
