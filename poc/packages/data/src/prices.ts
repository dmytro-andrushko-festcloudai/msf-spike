import { ValidationError } from './errors';
import type { Money, PriceType, Product, ProductPrice, SiteSettings, StoreProduct } from './types';

export const DEFAULT_CURRENCY = 'UAH';

export const siteCurrency = (settings: Pick<SiteSettings, 'currency'> | undefined): string => settings?.currency ?? DEFAULT_CURRENCY;

export function parseAmount(value: unknown, key: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || Math.round(value * 100) / 100 !== value) {
    throw new ValidationError(`Invalid ${key}`);
  }
  return value;
}

function parseCurrency(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z]{3}$/.test(value)) throw new ValidationError('Invalid currency');
  return value.toUpperCase();
}

/** What a PATCH asks of the prices of one product. `compareAt`: unset keeps it, `null` removes it. */
export interface PricePatch {
  sale: Money;
  compareAt?: Money | null;
}

/** `null` clears the site's prices. A bare number is the amount in the site's currency. */
export function parsePricePatch(raw: unknown, defaultCurrency: string): PricePatch | null {
  if (raw === null) return null;
  if (typeof raw === 'number') return { sale: { amount: parseAmount(raw, 'price'), currency: defaultCurrency } };
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new ValidationError('Invalid price');
  for (const key of Object.keys(raw)) {
    if (key !== 'amount' && key !== 'compareAt' && key !== 'currency') throw new ValidationError(`Unknown field price.${key}`);
  }
  const { amount, compareAt, currency } = raw as Record<string, unknown>;
  const sale = { amount: parseAmount(amount, 'price'), currency: currency === undefined ? defaultCurrency : parseCurrency(currency) };
  if (compareAt === undefined) return { sale };
  if (compareAt === null) return { sale, compareAt: null };
  const old = parseAmount(compareAt, 'compareAt');
  if (old <= sale.amount) throw new ValidationError('Invalid compareAt');
  return { sale, compareAt: { amount: old, currency: sale.currency } };
}

const recordOf = (prices: ProductPrice[], row: StoreProduct, type: PriceType) =>
  prices.find((p) => p.storeId === row.storeId && p.productId === row.id && p.type === type);

export function resolvePrice(
  product: StoreProduct,
  platform: Product | undefined,
  prices: ProductPrice[],
  currency: string,
): { price: Money; compareAt?: Money; source: 'platform' | 'site' } {
  const sale = recordOf(prices, product, 'SALE');
  const price: Money = sale?.money ?? { amount: platform?.price ?? 0, currency };
  const old = recordOf(prices, product, 'COMPARE_AT')?.money ?? (platform?.compareAtPrice === undefined ? undefined : { amount: platform.compareAtPrice, currency });
  const compareAt = old && old.currency === price.currency && old.amount > price.amount ? old : undefined;
  return { price, ...(compareAt ? { compareAt } : {}), source: sale || !platform ? 'site' : 'platform' };
}

/** Changes `prices` in place. */
export function setPrices(prices: ProductPrice[], row: StoreProduct, patch: PricePatch | null): void {
  if (patch === null && !row.platformProductId) throw new ValidationError('An own product needs a price');
  const keepCompare = patch !== null && patch.compareAt === undefined;
  const kept = prices.filter(
    (p) => p.storeId !== row.storeId || p.productId !== row.id || (keepCompare && p.type === 'COMPARE_AT'),
  );
  prices.splice(0, prices.length, ...kept);
  if (patch === null) return;
  const add = (type: PriceType, money: Money) => prices.push({ id: crypto.randomUUID(), storeId: row.storeId, productId: row.id, type, money });
  add('SALE', patch.sale);
  if (patch.compareAt) add('COMPARE_AT', patch.compareAt);
}
