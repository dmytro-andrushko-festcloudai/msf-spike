import { describe, expect, it } from 'vitest';
import { cacheControlOf } from './cache-policy';

const base = { tier: 'shared' as const, collectionId: 'col-merch' };

describe('cacheControlOf', () => {
  it('gives a static site with a catalog the shared dynamic lifetime, not a year at the edge', () => {
    expect(cacheControlOf({ ...base, serveType: 'static' })).toBe('public, s-maxage=60, stale-while-revalidate=300');
  });

  it('keeps the year for a static site without a catalog', () => {
    expect(cacheControlOf({ ...base, collectionId: '', serveType: 'static' })).toBe(
      'public, s-maxage=31536000, stale-while-revalidate=86400',
    );
  });

  it('leaves dynamic sites on their profile', () => {
    expect(cacheControlOf({ ...base, serveType: 'dynamic' })).toBe('public, s-maxage=60, stale-while-revalidate=300');
  });
});
