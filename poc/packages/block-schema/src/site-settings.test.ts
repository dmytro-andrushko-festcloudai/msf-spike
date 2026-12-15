import { describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  GA4_ID_RE,
  GTM_ID_RE,
  MAINTENANCE_TEXT_MAX,
  META_PIXEL_ID_RE,
  TIME_ZONES,
  currencyLabel,
  isCurrency,
  isTimeZone,
  timeZoneLabel,
} from './site-settings';

describe('time zones', () => {
  it('are a closed list that the runtime knows, each once', () => {
    expect(new Set(TIME_ZONES).size).toBe(TIME_ZONES.length);
    expect(TIME_ZONES).toContain('UTC');
    expect(TIME_ZONES).toContain('Europe/Kyiv');
    for (const zone of TIME_ZONES) expect(() => new Intl.DateTimeFormat('en', { timeZone: zone }), zone).not.toThrow();
  });

  it('accept only a value of the list, spelled exactly', () => {
    expect(isTimeZone('Europe/Kyiv')).toBe(true);
    for (const bad of ['Mars/Base', 'Europe/Kyiv ', 'europe/kyiv', '../', '__proto__', 'constructor', 'x'.repeat(5000), '', null, undefined, 3]) {
      expect(isTimeZone(bad), String(bad)).toBe(false);
    }
  });

  it('are labelled by the city and the region, and each label is unique', () => {
    expect(timeZoneLabel('Europe/Kyiv')).toBe('Kyiv (Europe)');
    expect(timeZoneLabel('America/Argentina/Buenos_Aires')).toBe('Buenos Aires (America)');
    expect(timeZoneLabel('UTC')).toBe('UTC');
    expect(new Set(TIME_ZONES.map(timeZoneLabel)).size).toBe(TIME_ZONES.length);
  });
});

describe('currencies', () => {
  it('are a closed list that starts with the default', () => {
    expect([...CURRENCIES]).toEqual(['UAH', 'EUR', 'USD', 'PLN', 'GBP']);
    expect(currencyLabel('EUR')).toBe('Euro (EUR)');
    for (const c of CURRENCIES) expect(currencyLabel(c)).toContain(`(${c})`);
  });

  it('accept only a code of the list in capitals', () => {
    expect(isCurrency('USD')).toBe(true);
    for (const bad of ['usd', 'BTC', 'USD ', '__proto__', 'x'.repeat(5000), '', null, undefined, 3]) expect(isCurrency(bad), String(bad)).toBe(false);
  });
});

describe('limits and ID patterns', () => {
  it('keep the documented shapes', () => {
    expect(MAINTENANCE_TEXT_MAX).toBe(300);
    expect(GA4_ID_RE.test('G-ABC123XYZ0')).toBe(true);
    expect(GTM_ID_RE.test('GTM-5KM2P8Q')).toBe(true);
    expect(META_PIXEL_ID_RE.test('1'.repeat(15))).toBe(true);
  });
});
