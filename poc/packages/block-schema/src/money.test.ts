import { describe, expect, it } from 'vitest';
import { formatMoney } from './money';

const plain = (s: string) => s.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats with the currency symbol and two decimals', () => {
    expect(plain(formatMoney({ amount: 12.5, currency: 'UAH' }, 'en-US'))).toBe('UAH 12.50');
    expect(plain(formatMoney({ amount: 1234, currency: 'USD' }, 'en-US'))).toBe('$1,234.00');
  });

  it('formats by the locale it is given, not by a fixed one', () => {
    const money = { amount: 1234.5, currency: 'UAH' };
    expect(plain(formatMoney(money, 'uk-UA'))).toMatch(/^1 234,50 (\u20B4|\u0433\u0440\u043d\.?)$/);
    expect(plain(formatMoney(money, 'en'))).not.toBe(plain(formatMoney(money, 'uk-UA')));
    expect(plain(formatMoney(money, 'en'))).toContain('1,234.50');
  });

  it('falls back to a plain string for a currency Intl does not know', () => {
    expect(formatMoney({ amount: 3, currency: 'zz' }, 'en')).toBe('3.00 zz');
  });
});
