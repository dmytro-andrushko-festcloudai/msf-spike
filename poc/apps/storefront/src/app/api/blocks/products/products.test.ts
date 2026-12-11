import { beforeEach, describe, expect, it } from 'vitest';
import { GET } from './route';

const get = async (query: string) => {
  const res = await GET(new Request(`http://x/api/blocks/products${query}`));
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() };
};

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('GET /api/blocks/products', () => {
  it('returns the products of the collection without a token', async () => {
    const r = await get('?collectionId=col-merch');
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.body.products).toHaveLength(5);
    expect(r.body.products.every((p: { collectionId: string }) => p.collectionId === 'col-merch')).toBe(true);
  });

  it('returns an empty list for an unknown collection', async () => {
    const r = await get('?collectionId=col-nope');
    expect(r.status).toBe(200);
    expect(r.body.products).toEqual([]);
  });

  it('rejects a missing or malformed collectionId with 400', async () => {
    for (const q of ['', '?collectionId=', '?collectionId=../x', '?collectionId=A%20B', `?collectionId=${'a'.repeat(65)}`]) {
      const r = await get(q);
      expect(r.status, q).toBe(400);
      expect(r.cache, q).toBe('no-store');
    }
  });
});
