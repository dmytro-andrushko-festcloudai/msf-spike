export interface Money {
  amount: number;
  currency: string;
}

export function formatMoney({ amount, currency }: Money, locale = 'uk-UA'): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
