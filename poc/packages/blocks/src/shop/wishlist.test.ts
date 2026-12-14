// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_WISHLIST, parseWishlist, readWishlist, toggleWishlistId, writeWishlist } from './wishlist';

describe('parseWishlist', () => {
  it('reads a list of ids', () => {
    expect(parseWishlist('["a","b"]')).toEqual(['a', 'b']);
  });

  it.each([null, '', 'not json', '{}', '"a"', '42', 'null'])('gives an empty list for %s', (raw) => {
    expect(parseWishlist(raw)).toEqual([]);
  });

  it('drops what is not a plain id and repeated ids', () => {
    expect(parseWishlist(JSON.stringify(['a', 1, null, '', 'a', { x: 1 }, 'b', 'x'.repeat(201)]))).toEqual(['a', 'b']);
  });

  it(`keeps at most ${MAX_WISHLIST} ids`, () => {
    const many = Array.from({ length: MAX_WISHLIST + 50 }, (_, i) => `p${i}`);
    expect(parseWishlist(JSON.stringify(many))).toHaveLength(MAX_WISHLIST);
  });
});

describe('toggleWishlistId', () => {
  it('adds an id that is missing and removes one that is there', () => {
    expect(toggleWishlistId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleWishlistId(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('does not grow past the limit, but still removes', () => {
    const full = Array.from({ length: MAX_WISHLIST }, (_, i) => `p${i}`);
    expect(toggleWishlistId(full, 'new')).toEqual(full);
    expect(toggleWishlistId(full, 'p0')).toHaveLength(MAX_WISHLIST - 1);
  });

  it('does not change the list it is given', () => {
    const list = ['a'];
    toggleWishlistId(list, 'b');
    expect(list).toEqual(['a']);
  });
});

describe('the stored wishlist', () => {
  beforeEach(() => localStorage.clear());

  it('is empty at first, and keeps what is written under msf:wishlist', () => {
    expect(readWishlist()).toEqual([]);
    writeWishlist(['a', 'b']);
    expect(localStorage.getItem('msf:wishlist')).toBe('["a","b"]');
    expect(readWishlist()).toEqual(['a', 'b']);
  });

  it('survives a storage that refuses to read', () => {
    localStorage.setItem('msf:wishlist', '{broken');
    expect(readWishlist()).toEqual([]);
  });
});
