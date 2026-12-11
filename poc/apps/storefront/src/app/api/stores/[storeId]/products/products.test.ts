import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { signToken } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { revalidateTag } from 'next/cache';
import { GET as listCatalogs } from '../../../catalogs/route';
import { POST as provision } from '../../../provision/route';
import { PATCH as patchStore } from '../route';
import { GET as listOrders } from '../orders/route';
import { GET as listProducts, POST as createProduct } from './route';
import { DELETE as deleteProduct, PATCH as patchProduct } from './[productId]/route';
import { POST as unlinkProduct } from './[productId]/unlink/route';
import { GET as listPlatform, POST as addPlatform } from './platform/route';
import { GET as listImportable, POST as importProducts } from './import/route';
import { POST as importCatalogs } from './catalogs/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

type Who = keyof typeof tokens | null;

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: Who,
  opts: { params?: Record<string, string>; method?: 'GET' | 'PATCH' | 'POST' | 'DELETE'; body?: unknown; query?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  const req = new Request(`http://x/api/test${opts.query ?? ''}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) } as never);
  return { status: res.status, cache: res.headers.get('cache-control'), body: res.status === 204 ? null : await res.json() };
}

const siteA = { storeId: 'store-a' };

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
});

describe('admin shop API', () => {
  it('requires a token on every route', async () => {
    const params = { ...siteA, productId: 'mr-1' };
    expect((await call(listCatalogs, null)).status).toBe(401);
    expect((await call(listProducts, null, { params })).status).toBe(401);
    expect((await call(patchProduct, null, { params, method: 'PATCH', body: {} })).status).toBe(401);
    expect((await call(listOrders, null, { params })).status).toBe(401);
    expect((await call(patchStore, null, { params, method: 'PATCH', body: { shopEnabled: false } })).status).toBe(401);
    for (const route of [createProduct, deleteProduct, unlinkProduct, listPlatform, addPlatform, listImportable, importProducts, importCatalogs]) {
      expect((await call(route, null, { params, method: 'POST', body: {} })).status).toBe(401);
    }
    expect((await call(provision, null, { body: { name: 'S', subdomain: 'no-token', templateId: 'tpl-fashion' } })).status).toBe(401);
  });

  it('lists the catalogs', async () => {
    const r = await call(listCatalogs, 'a');
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.body.catalogs.map((c: { id: string }) => c.id)).toEqual(['col-drinks', 'col-souvenirs', 'col-bakery', 'col-merch', 'col-grocery']);
    expect(r.body.catalogs.map((c: { productCount: number }) => c.productCount)).toEqual([5, 5, 5, 5, 5]);
  });

  it('returns 403 for another tenant\'s site', async () => {
    const params = { storeId: 'store-b1' };
    expect((await call(listProducts, 'a', { params })).status).toBe(403);
    expect((await call(listOrders, 'a', { params })).status).toBe(403);
    expect((await call(patchProduct, 'a', { params: { ...params, productId: 'mr-1' }, method: 'PATCH', body: { title: 'x' } })).status).toBe(403);
  });

  it('a PATCH shows up in the next product list', async () => {
    const params = { ...siteA, productId: 'mr-1' };
    const patched = await call(patchProduct, 'a', { params, method: 'PATCH', body: { title: 'Renamed' } });
    expect(patched.status).toBe(200);
    expect(patched.body.name).toBe('Renamed');
    const list = await call(listProducts, 'a', { params: siteA });
    expect(list.body.products.find((p: { id: string }) => p.id === 'mr-1').name).toBe('Renamed');
  });

  it('rejects a non-boolean hidden flag with 400', async () => {
    const r = await call(patchProduct, 'a', { params: { ...siteA, productId: 'mr-1' }, method: 'PATCH', body: { hidden: 'yes' } });
    expect(r.status).toBe(400);
  });

  it('a price on a linked product overrides the platform and null removes it', async () => {
    const params = { ...siteA, productId: 'mr-1' };
    const before = (await call(listProducts, 'a', { params: siteA })).body.products.find((p: { id: string }) => p.id === 'mr-1');
    expect(before.priceSource).toBe('platform');
    const set = await call(patchProduct, 'a', { params, method: 'PATCH', body: { price: { amount: 99.5, compareAt: 120 } } });
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ price: { amount: 99.5, currency: 'UAH' }, compareAt: { amount: 120 }, priceSource: 'site' });
    const listed = (await call(listProducts, 'a', { params: siteA })).body.products.find((p: { id: string }) => p.id === 'mr-1');
    expect(listed.priceSource).toBe('site');
    const reset = await call(patchProduct, 'a', { params, method: 'PATCH', body: { price: null } });
    expect(reset.body).toMatchObject({ price: before.price, priceSource: 'platform' });
  });

  it('rejects an invalid price with a 400 and a message', async () => {
    const params = { ...siteA, productId: 'mr-1' };
    for (const price of [{ amount: 0 }, { amount: -1 }, { amount: 1.234 }, { amount: 5, compareAt: 5 }, { amount: 5, currency: 'nope' }, 'free']) {
      const r = await call(patchProduct, 'a', { params, method: 'PATCH', body: { price } });
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/^(Invalid|Unknown)/);
    }
    const made = await call(createProduct, 'a', { params: siteA, body: { title: 'Mug', price: 5 } });
    const own = await call(patchProduct, 'a', { params: { ...siteA, productId: made.body.id }, method: 'PATCH', body: { price: null } });
    expect(own.status).toBe(400);
    expect(own.body.error).toBe('An own product needs a price');
  });

  it('does not let another tenant set a price', async () => {
    const r = await call(patchProduct, 'b', { params: { ...siteA, productId: 'mr-1' }, method: 'PATCH', body: { price: { amount: 1 } } });
    expect(r.status).toBe(403);
    const mine = (await call(listProducts, 'a', { params: siteA })).body.products.find((p: { id: string }) => p.id === 'mr-1');
    expect(mine.priceSource).toBe('platform');
  });

  it('provisions a site on the coffee catalog and lists its five products', async () => {
    const r = await call(provision, 'a', {
      body: { name: 'Coffee shop', subdomain: 'coffee-api', templateId: 'tpl-fashion', catalogId: 'col-drinks' },
    });
    expect(r.status).toBe(202);
    expect(r.body.status).toBe('done');
    const products = await call(listProducts, 'a', { params: { storeId: r.body.storeId } });
    expect(products.body.products.map((p: { id: string }) => p.id)).toEqual(['dr-1', 'dr-2', 'dr-3', 'dr-4', 'dr-5']);
  });

  it('creates, unlinks and deletes products, revalidating only this site', async () => {
    const made = await call(createProduct, 'a', { params: siteA, body: { title: 'Mug', price: 5 } });
    expect(made.status).toBe(201);
    expect(made.body.sku).toBe('OWN-001');
    expect((await call(listProducts, 'a', { params: siteA })).body.nextSku).toBe('OWN-002');

    const unlinked = await call(unlinkProduct, 'a', { params: { ...siteA, productId: 'mr-1' }, method: 'POST' });
    expect(unlinked.body).toMatchObject({ id: 'mr-1', sku: 'OWN-002' });
    expect(unlinked.body.platformProductId).toBeUndefined();

    vi.mocked(revalidateTag).mockClear();
    const removed = await call(deleteProduct, 'a', { params: { ...siteA, productId: made.body.id }, method: 'DELETE' });
    expect(removed.status).toBe(204);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([['store:store-a', { expire: 0 }]]);
  });

  it('removes a linked product', async () => {
    const r = await call(deleteProduct, 'a', { params: { ...siteA, productId: 'mr-1' }, method: 'DELETE' });
    expect(r.status).toBe(204);
    const ids = (await call(listProducts, 'a', { params: siteA })).body.products.map((p: { id: string }) => p.id);
    expect(ids).toEqual(['mr-2', 'mr-3', 'mr-4', 'mr-5']);
  });

  it('imports a catalog once and revalidates the site', async () => {
    vi.mocked(revalidateTag).mockClear();
    const first = await call(importCatalogs, 'a', { params: siteA, body: { catalogIds: ['col-drinks'] } });
    expect(first.body.products).toHaveLength(5);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect((await call(importCatalogs, 'a', { params: siteA, body: { catalogIds: ['col-drinks'] } })).body.products).toEqual([]);
    expect((await call(importCatalogs, 'b', { params: siteA, body: { catalogIds: ['col-drinks'] } })).status).toBe(403);
    expect((await call(importCatalogs, 'a', { params: siteA, body: { catalogIds: 'col-drinks' } })).status).toBe(400);
  });

  it('adds a platform product once', async () => {
    const offers = await call(listPlatform, 'a', { params: siteA });
    expect(offers.body.products.find((p: { id: string }) => p.id === 'dr-1')).toMatchObject({ onSite: false });
    const added = await call(addPlatform, 'a', { params: siteA, body: { productIds: ['dr-1'] } });
    expect(added.body.products).toHaveLength(1);
    expect((await call(addPlatform, 'a', { params: siteA, body: { productIds: ['dr-1'] } })).body.products).toEqual([]);
  });

  it('imports from another site of the same tenant only', async () => {
    const params = { storeId: 'store-b2' };
    const made = await call(createProduct, 'b', { params, body: { title: 'Theirs', price: 2, sku: 'THEIRS' } });
    const site = { storeId: 'store-b1' };
    const offers = await call(listImportable, 'b', { params: site, query: '?from=store-b2' });
    expect(offers.body.products.find((p: { id: string }) => p.id === made.body.id)).toMatchObject({ onSite: false });
    const imported = await call(importProducts, 'b', { params: site, body: { sourceStoreId: 'store-b2', productIds: [made.body.id] } });
    expect(imported.body.products[0]).toMatchObject({ sku: 'THEIRS', name: 'Theirs' });
    expect(imported.body.products[0].platformProductId).toBeUndefined();

    expect((await call(listImportable, 'a', { params: siteA, query: '?from=store-b2' })).status).toBe(403);
    expect((await call(importProducts, 'a', { params: siteA, body: { sourceStoreId: 'store-b2', productIds: [made.body.id] } })).status).toBe(403);
    expect((await call(createProduct, 'a', { params, body: { title: 'x', price: 1 } })).status).toBe(403);
  });

  it('turning the shop off leaves the product and order lists answering', async () => {
    vi.mocked(revalidateTag).mockClear();
    const off = await call(patchStore, 'a', { params: siteA, method: 'PATCH', body: { shopEnabled: false } });
    expect(off.status).toBe(200);
    expect(off.body.shopEnabled).toBe(false);
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect((await call(listProducts, 'a', { params: siteA })).body.products).toEqual([]);
    expect((await call(listOrders, 'a', { params: siteA })).body.orders).toEqual([]);
  });

  it('refuses a shop change together with settings or theme instead of ignoring it', async () => {
    for (const extra of [{ theme: { primary: '#000000' } }, { settings: {} }]) {
      const r = await call(patchStore, 'a', { params: siteA, method: 'PATCH', body: { shopEnabled: false, ...extra } });
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/on its own/);
    }
    expect((await call(listProducts, 'a', { params: siteA })).body.products.length).toBeGreaterThan(0);
  });

  it('rejects an unknown catalogId with 400', async () => {
    const r = await call(patchStore, 'a', { params: siteA, method: 'PATCH', body: { shopEnabled: true, catalogId: 'nope' } });
    expect(r.status).toBe(400);
  });
});
