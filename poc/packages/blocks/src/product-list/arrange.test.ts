import { describe, expect, it } from 'vitest';
import { arrange, MAX_QUERY, pageCount, windowOf } from './arrange';

const cards = [
  { name: 'Green tea', price: 12 },
  { name: 'Black coffee', price: 9.5 },
  { name: 'Espresso beans', price: 20 },
  { name: 'Čaj mátový', price: 7 },
];

describe('arrange', () => {
  it('keeps the order of the catalog when nothing is asked', () => {
    expect(arrange(cards, { query: '', sort: 'default' })).toEqual([0, 1, 2, 3]);
  });

  it('finds the cards whose name contains the words, in any case and ignoring the spaces around', () => {
    expect(arrange(cards, { query: '  COFFEE ', sort: 'default' })).toEqual([1]);
    expect(arrange(cards, { query: 'e', sort: 'default' })).toEqual([0, 1, 2]);
    expect(arrange(cards, { query: 'nothing', sort: 'default' })).toEqual([]);
  });

  it('takes the text as plain text, never as a pattern', () => {
    expect(arrange(cards, { query: '.*', sort: 'default' })).toEqual([]);
    expect(arrange(cards, { query: '(a+)+$', sort: 'default' })).toEqual([]);
  });

  it('cuts a very long query instead of searching for all of it', () => {
    const long = 'tea'.padEnd(MAX_QUERY + 50, ' ');
    expect(arrange(cards, { query: long, sort: 'default' })).toEqual([0]);
    expect(arrange(cards, { query: 'x'.repeat(MAX_QUERY * 10), sort: 'default' })).toEqual([]);
  });

  it('sorts by price in both directions and by name, keeping the catalog order for equal ones', () => {
    expect(arrange(cards, { query: '', sort: 'priceAsc' })).toEqual([3, 1, 0, 2]);
    expect(arrange(cards, { query: '', sort: 'priceDesc' })).toEqual([2, 0, 1, 3]);
    expect(arrange(cards, { query: '', sort: 'name' })).toEqual([1, 3, 2, 0].sort((a, b) => cards[a]!.name.localeCompare(cards[b]!.name)));
    const same = [{ name: 'b', price: 1 }, { name: 'a', price: 1 }];
    expect(arrange(same, { query: '', sort: 'priceAsc' })).toEqual([0, 1]);
  });

  it('sorts only what was found', () => {
    expect(arrange(cards, { query: 'e', sort: 'priceDesc' })).toEqual([2, 0, 1]);
  });
});

describe('arrange of the recent ones', () => {
  const withIds = cards.map((c, i) => ({ ...c, id: `p${i}` }));

  it('shows only the products with these ids, in the order of the ids', () => {
    expect(arrange(withIds, { query: '', sort: 'default', only: ['p2', 'p0'] })).toEqual([2, 0]);
  });

  it('skips an id that is not among the cards, and a repeated one', () => {
    expect(arrange(withIds, { query: '', sort: 'default', only: ['x', 'p1', 'p1', 'p3'] })).toEqual([1, 3]);
    expect(arrange(withIds, { query: '', sort: 'default', only: [] })).toEqual([]);
  });

  it('still searches and sorts what is left', () => {
    expect(arrange(withIds, { query: 'e', sort: 'priceAsc', only: ['p0', 'p1', 'p2', 'p3'] })).toEqual([1, 0, 2]);
  });
});

describe('pageCount and windowOf', () => {
  it('counts pages, at least one', () => {
    expect(pageCount(0, 12)).toBe(1);
    expect(pageCount(12, 12)).toBe(1);
    expect(pageCount(13, 12)).toBe(2);
  });

  it('cuts the page out of the found cards', () => {
    const found = [5, 6, 7, 8, 9];
    expect(windowOf(found, { mode: 'pages', pageSize: 2, step: 2 })).toEqual([7, 8]);
    expect(windowOf(found, { mode: 'pages', pageSize: 2, step: 3 })).toEqual([9]);
    expect(windowOf(found, { mode: 'pages', pageSize: 2, step: 99 })).toEqual([9]);
  });

  it('shows more cards from the start each time with Show more', () => {
    const found = [5, 6, 7, 8, 9];
    expect(windowOf(found, { mode: 'more', pageSize: 2, step: 1 })).toEqual([5, 6]);
    expect(windowOf(found, { mode: 'more', pageSize: 2, step: 2 })).toEqual([5, 6, 7, 8]);
    expect(windowOf(found, { mode: 'more', pageSize: 2, step: 9 })).toEqual(found);
  });

  it('shows everything when neither is on', () => {
    expect(windowOf([1, 2, 3], { mode: 'all', pageSize: 2, step: 1 })).toEqual([1, 2, 3]);
  });
});
