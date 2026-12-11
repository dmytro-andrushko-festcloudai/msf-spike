import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { signToken } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { revalidateTag } from 'next/cache';
import { GET as listCatalogs } from '../../../catalogs/route';
import { POST as provision } from '../../../provision/route';
import { PATCH as patchStore } from '../route';
import { GET as listOrders } from '../orders/route';
import { GET as listProducts } from './route';
import { PATCH as patchProduct } from './[productId]/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

type Who = keyof typeof tokens | null;

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: Who,
  opts: { params?: Record<string, string>; method?: 'GET' | 'PATCH' | 'POST'; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  const req = new Request('http://x/api/test', {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) } as never);
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() };
}

const siteA = { storeId: 'store-a' };

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
});

describe('admin shop API', () => {
  it('requires a token on every route', async () => {
    const params = { ...siteA, productId: 'p-1' };
    expect((await call(listCatalogs, null)).status).toBe(401);
    expect((await call(listProducts, null, { params })).status).toBe(401);
    expect((await call(patchProduct, null, { params, method: 'PATCH', body: {} })).status).toBe(401);
    expect((await call(listOrders, null, { params })).status).toBe(401);
    expect((await call(patchStore, null, { params, method: 'PATCH', body: { catalogId: '' } })).status).toBe(401);
    expect((await call(provision, null, { body: { name: 'S', subdomain: 'no-token', templateId: 'tpl-fashion' } })).status).toBe(401);
  });

  it('lists the catalogs', async () => {
    const r = await call(listCatalogs, 'a');
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.body.catalogs.map((c: { id: string }) => c.id)).toEqual(['col-demo', 'col-coffee', 'col-drinks', 'col-souvenirs', 'col-bakery', 'col-merch', 'col-grocery']);
    expect(r.body.catalogs.map((c: { productCount: number }) => c.productCount)).toEqual([24, 6, 5, 5, 5, 5, 5]);
  });

  it('returns 403 for another tenant\'s site', async () => {
    const params = { storeId: 'store-b1' };
    expect((await call(listProducts, 'a', { params })).status).toBe(403);
    expect((await call(listOrders, 'a', { params })).status).toBe(403);
    expect((await call(patchProduct, 'a', { params: { ...params, productId: 'p-1' }, method: 'PATCH', body: { shared: { title: 'x' } } })).status).toBe(403);
  });

  it('a PATCH shows up in the next product list', async () => {
    const params = { ...siteA, productId: 'p-1' };
    const patched = await call(patchProduct, 'a', { params, method: 'PATCH', body: { shared: { title: 'Renamed' } } });
    expect(patched.status).toBe(200);
    expect(patched.body.name).toBe('Renamed');
    const list = await call(listProducts, 'a', { params: siteA });
    expect(list.body.products.find((p: { id: string }) => p.id === 'p-1').name).toBe('Renamed');
  });

  it('rejects a non-boolean hidden flag with 400', async () => {
    const r = await call(patchProduct, 'a', { params: { ...siteA, productId: 'p-1' }, method: 'PATCH', body: { override: { hidden: 'yes' } } });
    expect(r.status).toBe(400);
  });

  it('provisions a site on the coffee catalog and lists its six products', async () => {
    const r = await call(provision, 'a', {
      body: { name: 'Coffee shop', subdomain: 'coffee-api', templateId: 'tpl-fashion', catalogId: 'col-coffee' },
    });
    expect(r.status).toBe(202);
    expect(r.body.status).toBe('done');
    const products = await call(listProducts, 'a', { params: { storeId: r.body.storeId } });
    expect(products.body.products.map((p: { id: string }) => p.id)).toEqual(['c-1', 'c-2', 'c-3', 'c-4', 'c-5', 'c-6']);
  });

  it('revalidates this site after a product edit, and every site on the same catalog after a shared edit', async () => {
    const other = await getData().stores.create(
      'tenant-a',
      { name: 'Second', subdomain: 'second-a', templateId: 'tpl-fashion', catalogId: 'col-demo' },
      'user-a',
    );
    vi.mocked(revalidateTag).mockClear();
    await call(patchProduct, 'a', { params: { ...siteA, productId: 'p-1' }, method: 'PATCH', body: { override: { hidden: true } } });
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect(revalidateTag).not.toHaveBeenCalledWith(`store:${other.id}`, { expire: 0 });
    vi.mocked(revalidateTag).mockClear();
    await call(patchProduct, 'a', { params: { ...siteA, productId: 'p-1' }, method: 'PATCH', body: { shared: { title: 'Shared' } } });
    expect(revalidateTag).toHaveBeenCalledWith(`store:${other.id}`, { expire: 0 });
  });

  it('turning the shop off with an empty catalogId leaves the product and order lists answering', async () => {
    vi.mocked(revalidateTag).mockClear();
    const off = await call(patchStore, 'a', { params: siteA, method: 'PATCH', body: { catalogId: '' } });
    expect(off.status).toBe(200);
    expect(off.body.collectionId).toBe('');
    expect(revalidateTag).toHaveBeenCalledWith('store:store-a', { expire: 0 });
    expect((await call(listProducts, 'a', { params: siteA })).body.products).toEqual([]);
    expect((await call(listOrders, 'a', { params: siteA })).body.orders).toEqual([]);
  });

  it('refuses catalogId together with settings or theme instead of ignoring it', async () => {
    for (const extra of [{ theme: { primary: '#000000' } }, { settings: {} }]) {
      const r = await call(patchStore, 'a', { params: siteA, method: 'PATCH', body: { catalogId: '', ...extra } });
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/catalogId|on its own/);
    }
    expect((await call(listProducts, 'a', { params: siteA })).body.products.length).toBeGreaterThan(0);
  });

  it('rejects an unknown catalogId with 400', async () => {
    const r = await call(patchStore, 'a', { params: siteA, method: 'PATCH', body: { catalogId: 'nope' } });
    expect(r.status).toBe(400);
  });
});
