export interface Money {
  amount: number;
  currency: string;
}

export function formatMoney({ amount, currency }: Money, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
