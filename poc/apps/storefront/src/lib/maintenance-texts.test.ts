import { SUPPORTED_LOCALES } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { MAINTENANCE_TEXTS, maintenanceTextsOf } from './maintenance-texts';

describe('the texts of the maintenance page', () => {
  it('exist for every language of the closed list, each with every key and none empty', () => {
    const keys = Object.keys(MAINTENANCE_TEXTS.en).sort();
    for (const locale of SUPPORTED_LOCALES) {
      expect(Object.keys(MAINTENANCE_TEXTS[locale]).sort(), locale).toEqual(keys);
      for (const text of Object.values(MAINTENANCE_TEXTS[locale])) expect(text.trim(), locale).not.toBe('');
    }
    expect(Object.keys(MAINTENANCE_TEXTS).sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });

  it('are translated, not copies of English', () => {
    expect(MAINTENANCE_TEXTS.uk.title).not.toBe(MAINTENANCE_TEXTS.en.title);
    expect(MAINTENANCE_TEXTS.pl.title).not.toBe(MAINTENANCE_TEXTS.en.title);
  });

  it('read an unknown language, or one that is no own key, as English', () => {
    for (const locale of ['de', '', '__proto__', 'constructor', 'toString']) expect(maintenanceTextsOf(locale), locale).toBe(MAINTENANCE_TEXTS.en);
  });
});
