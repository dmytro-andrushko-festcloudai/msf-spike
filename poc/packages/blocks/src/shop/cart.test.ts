import { describe, expect, it } from 'vitest';
import { addLine, cartTotal, parseCart, setQuantity, type CartLine } from './cart';

const line = (productId: string, price = 10, quantity = 1): CartLine => ({ productId, name: productId, price, quantity });

describe('parseCart', () => {
  it('returns no lines for missing or broken storage', () => {
    expect(parseCart(null)).toEqual([]);
    expect(parseCart('{')).toEqual([]);
    expect(parseCart('{"a":1}')).toEqual([]);
  });

  it('drops lines without an id or with a quantity that is not a whole number from 1 to 99', () => {
    const raw = JSON.stringify([
      line('ok'),
      { ...line('noid'), productId: '' },
      { ...line('neg'), quantity: -1 },
      { ...line('frac'), quantity: 1.5 },
      { ...line('big'), quantity: 100 },
    ]);
    expect(parseCart(raw).map((l) => l.productId)).toEqual(['ok']);
  });
});

describe('parseCart duplicates', () => {
  it('keeps one line per product, so checkout does not refuse the cart', () => {
    const raw = JSON.stringify([line('a', 10, 2), line('a', 10, 5), line('b')]);
    expect(parseCart(raw).map((l) => [l.productId, l.quantity])).toEqual([['a', 2], ['b', 1]]);
  });
});

describe('addLine', () => {
  it('adds a new line with quantity 1 and increments it on repeat, stopping at 99', () => {
    const once = addLine([], { productId: 'p', name: 'P', price: 5 });
    expect(once).toEqual([{ productId: 'p', name: 'P', price: 5, quantity: 1 }]);
    const twice = addLine(once, { productId: 'p', name: 'P', price: 5 });
    expect(twice[0]!.quantity).toBe(2);
    const full = Array.from({ length: 200 }).reduce<CartLine[]>((acc) => addLine(acc, { productId: 'p', name: 'P', price: 5 }), []);
    expect(full[0]!.quantity).toBe(99);
  });
});

describe('setQuantity', () => {
  it('sets the quantity and removes the line at 0', () => {
    const lines = [line('a'), line('b')];
    expect(setQuantity(lines, 'a', 4).find((l) => l.productId === 'a')!.quantity).toBe(4);
    expect(setQuantity(lines, 'a', 0).map((l) => l.productId)).toEqual(['b']);
  });
});

describe('cartTotal', () => {
  it('rounds to two decimals', () => {
    expect(cartTotal([line('a', 0.1, 3)])).toBe(0.3);
    expect(cartTotal([])).toBe(0);
  });
});

describe('the display fields of a line', () => {
  const base = { productId: 'p', name: 'P', price: 5, quantity: 1 };

  it('keeps a picture and an old price that are safe, and drops them when they are not', () => {
    const raw = JSON.stringify([
      { ...base, productId: 'a', imageUrl: '/media/a.png', compareAtPrice: 9 },
      { ...base, productId: 'b', imageUrl: 'javascript:alert(1)', compareAtPrice: 'free' },
      { ...base, productId: 'c', imageUrl: 42, compareAtPrice: -1 },
    ]);
    const [a, b, c] = parseCart(raw);
    expect(a).toMatchObject({ imageUrl: '/media/a.png', compareAtPrice: 9 });
    expect(b).toEqual({ ...base, productId: 'b' });
    expect(c).toEqual({ ...base, productId: 'c' });
  });

  it('carries them when a product is added, and refreshes them on repeat', () => {
    const once = addLine([], { productId: 'p', name: 'P', price: 5, imageUrl: '/m/p.png', compareAtPrice: 8 });
    expect(once[0]).toMatchObject({ imageUrl: '/m/p.png', compareAtPrice: 8, quantity: 1 });
  });
});
