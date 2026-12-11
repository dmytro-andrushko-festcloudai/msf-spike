import { describe, expect, it } from 'vitest';
import { formatMoney } from './money';

const plain = (s: string) => s.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats with the currency symbol and two decimals', () => {
    expect(plain(formatMoney({ amount: 12.5, currency: 'UAH' }, 'en-US'))).toBe('UAH 12.50');
    expect(plain(formatMoney({ amount: 1234, currency: 'USD' }, 'en-US'))).toBe('$1,234.00');
  });

  it('defaults to the Ukrainian locale', () => {
    expect(plain(formatMoney({ amount: 1234.5, currency: 'UAH' }))).toMatch(/^1 234,50 (\u20B4|\u0433\u0440\u043d\.?)$/);
  });

  it('falls back to a plain string for a currency Intl does not know', () => {
    expect(formatMoney({ amount: 3, currency: 'zz' })).toBe('3.00 zz');
  });
});
