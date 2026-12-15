import { describe, expect, it } from 'vitest';
import { ValidationError } from './errors';
import { parseAmount, parsePricePatch, resolvePrice, setPrices, startingPrices } from './prices';
import type { Product, ProductPrice, StoreProduct } from './types';

const platform: Product = { id: 'p1', collectionId: 'c', sku: 'P1', name: 'Mug', description: '', price: 100, imageUrl: '', compareAtPrice: 130 };
const linked: StoreProduct = { id: 'p1', storeId: 'a', platformProductId: 'p1', hidden: false };
const own: StoreProduct = { id: 'own-1', storeId: 'a', sku: 'OWN-001', hidden: false };
const record = (over: Partial<ProductPrice> & Pick<ProductPrice, 'type' | 'money'>): ProductPrice => ({
  id: `${over.type}-${over.productId ?? 'p1'}`,
  storeId: 'a',
  productId: 'p1',
  ...over,
});

describe('resolvePrice', () => {
  it('reads the prices of the site and ignores the platform', () => {
    const prices = [
      record({ type: 'SALE', money: { amount: 80, currency: 'UAH' } }),
      record({ type: 'COMPARE_AT', money: { amount: 120, currency: 'UAH' } }),
    ];
    expect(resolvePrice(linked, prices, 'UAH')).toEqual({ price: { amount: 80, currency: 'UAH' }, compareAt: { amount: 120, currency: 'UAH' } });
  });

  it('takes the currency from the record, then from the site', () => {
    const prices = [record({ type: 'SALE', money: { amount: 5, currency: 'USD' } })];
    expect(resolvePrice(linked, prices, 'UAH').price.currency).toBe('USD');
    expect(resolvePrice(linked, [], 'EUR').price.currency).toBe('EUR');
  });

  it('leaves out a compare-at price that is not above the price', () => {
    const sale = record({ type: 'SALE', money: { amount: 140, currency: 'UAH' } });
    const old = record({ type: 'COMPARE_AT', money: { amount: 130, currency: 'UAH' } });
    expect(resolvePrice(linked, [sale, old], 'UAH').compareAt).toBeUndefined();
    const equal = record({ type: 'COMPARE_AT', money: { amount: 140, currency: 'UAH' } });
    expect(resolvePrice(linked, [sale, equal], 'UAH').compareAt).toBeUndefined();
  });

  it('prices an own product from its record', () => {
    const prices = [record({ productId: 'own-1', type: 'SALE', money: { amount: 12.5, currency: 'UAH' } })];
    expect(resolvePrice(own, prices, 'UAH')).toEqual({ price: { amount: 12.5, currency: 'UAH' } });
  });

  it('does not show the price of site A on site B', () => {
    const prices = [record({ storeId: 'a', type: 'SALE', money: { amount: 80, currency: 'UAH' } })];
    const onB: StoreProduct = { ...linked, storeId: 'b' };
    expect(resolvePrice(onB, prices, 'UAH').price.amount).toBe(0);
  });
});

describe('startingPrices', () => {
  it('copies the platform price and a higher old price in the currency of the site', () => {
    expect(startingPrices(platform, 'EUR')).toEqual({ sale: { amount: 100, currency: 'EUR' }, compareAt: { amount: 130, currency: 'EUR' } });
  });

  it('leaves out an old price that is not higher', () => {
    expect(startingPrices({ ...platform, compareAtPrice: 100 }, 'UAH')).toEqual({ sale: { amount: 100, currency: 'UAH' } });
    expect(startingPrices({ ...platform, compareAtPrice: undefined }, 'UAH')).toEqual({ sale: { amount: 100, currency: 'UAH' } });
  });
});

describe('setPrices', () => {
  it('replaces the records of one product and keeps the others', () => {
    const prices = [
      record({ type: 'SALE', money: { amount: 1, currency: 'UAH' } }),
      record({ productId: 'p2', type: 'SALE', money: { amount: 2, currency: 'UAH' } }),
    ];
    setPrices(prices, linked, { sale: { amount: 9, currency: 'UAH' }, compareAt: { amount: 12, currency: 'UAH' } });
    expect(prices.filter((p) => p.productId === 'p1').map((p) => [p.type, p.money.amount])).toEqual([['SALE', 9], ['COMPARE_AT', 12]]);
    expect(prices.filter((p) => p.productId === 'p2')).toHaveLength(1);
  });

  it('keeps the compare-at price when the patch does not mention it, and drops it for null', () => {
    const prices = [record({ type: 'COMPARE_AT', money: { amount: 12, currency: 'UAH' } })];
    setPrices(prices, linked, { sale: { amount: 9, currency: 'UAH' } });
    expect(prices.map((p) => p.type).sort()).toEqual(['COMPARE_AT', 'SALE']);
    setPrices(prices, linked, { sale: { amount: 9, currency: 'UAH' }, compareAt: null });
    expect(prices.map((p) => p.type)).toEqual(['SALE']);
  });

  it('refuses to clear the price of any product', () => {
    expect(() => setPrices([], own, null)).toThrow(new ValidationError('A product needs a price'));
    expect(() => setPrices([], linked, null)).toThrow(new ValidationError('A product needs a price'));
  });
});

describe('parsing', () => {
  it('rejects an amount of 0, -1 and 1.234', () => {
    for (const bad of [0, -1, 1.234, '5', NaN, Infinity]) expect(() => parseAmount(bad, 'price')).toThrow(ValidationError);
    expect(parseAmount(1.23, 'price')).toBe(1.23);
  });

  it('reads a bare amount, an object and null', () => {
    expect(parsePricePatch(5, 'UAH')).toEqual({ sale: { amount: 5, currency: 'UAH' } });
    expect(parsePricePatch({ amount: 5, compareAt: 8, currency: 'usd' }, 'UAH')).toEqual({
      sale: { amount: 5, currency: 'USD' },
      compareAt: { amount: 8, currency: 'USD' },
    });
    expect(parsePricePatch({ amount: 5, compareAt: null }, 'UAH')).toEqual({ sale: { amount: 5, currency: 'UAH' }, compareAt: null });
    expect(parsePricePatch(null, 'UAH')).toBeNull();
  });

  it('rejects a bad price object', () => {
    for (const bad of [{}, { amount: 0 }, { amount: 5, compareAt: 5 }, { amount: 5, currency: 'US' }, { amount: 5, extra: 1 }, 'x', [1]]) {
      expect(() => parsePricePatch(bad, 'UAH')).toThrow(ValidationError);
    }
  });
});

describe('the currency of a price', () => {
  it('is one of the closed list, in capitals or lower case', () => {
    expect(parsePricePatch({ amount: 5, currency: 'eur' }, 'UAH')).toEqual({ sale: { amount: 5, currency: 'EUR' } });
    for (const currency of ['BTC', 'XXX', 'ABCD', '', 'U1H', 5]) {
      expect(() => parsePricePatch({ amount: 5, currency }, 'UAH'), String(currency)).toThrow(ValidationError);
    }
  });
});
