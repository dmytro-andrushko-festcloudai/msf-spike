import { beforeEach, describe, expect, it } from 'vitest';
import { getData } from '../../../../lib/data';
import { GET } from './route';

const get = async (query: string, host?: string) => {
  const res = await GET(new Request(`http://x/api/blocks/products${query}`, host ? { headers: { host } } : undefined));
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

describe('GET /api/blocks/products while a site is closed', () => {
  const close = async (storeId = 'store-a', tenant = 'tenant-a') => {
    await getData().stores.updateSettings(tenant, storeId, { maintenance: { enabled: true } }, 'user');
    await getData().publish.create(tenant, storeId, 'user', { settings: true });
  };

  it('answers 503 when asked on the host of a closed site', async () => {
    await close();
    const r = await get('?collectionId=col-merch', 'store-a.localhost:3100');
    expect(r.status).toBe(503);
    expect(r.cache).toBe('no-store');
    expect(r.body.products).toBeUndefined();
  });

  it('still answers the editor host, an open site and a draft that is on', async () => {
    await close();
    expect((await get('?collectionId=col-merch', 'localhost:3100')).status).toBe(200);
    expect((await get('?collectionId=col-merch', 'store-b1.localhost:3100')).status).toBe(200);
    expect((await get('?collectionId=col-merch')).status).toBe(200);
    delete (globalThis as { __pocData?: unknown }).__pocData;
    await getData().stores.updateSettings('tenant-a', 'store-a', { maintenance: { enabled: true } }, 'user');
    expect((await get('?collectionId=col-merch', 'store-a.localhost:3100')).status).toBe(200);
  });
});
