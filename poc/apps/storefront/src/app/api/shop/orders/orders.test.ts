import { beforeEach, describe, expect, it } from 'vitest';
import { getData } from '../../../../lib/data';
import { POST } from './route';

const customer = { name: 'Ann', phone: '+380 50 123 45 67' };
const host = 'store-a.localhost:3100';

async function place(h: string, body: unknown) {
  const res = await POST(
    new Request('http://store-a.localhost:3100/api/shop/orders', {
      method: 'POST',
      headers: { host: h, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() };
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('POST /api/shop/orders', () => {
  it('places an order for the host site with the total computed on the server', async () => {
    const price = (await getData().catalog.products('col-merch')).find((p) => p.id === 'mr-1')!.price;
    const r = await place(host, { ...customer, lines: [{ productId: 'mr-1', quantity: 2, price: 1 }] });
    expect(r.status).toBe(201);
    expect(r.cache).toBe('no-store');
    expect(r.body).toEqual({ number: 1, total: price * 2, token: expect.any(String) });
  });

  it('answers 404 for a host no site has', async () => {
    const r = await place('nobody.localhost', { ...customer, lines: [{ productId: 'mr-1', quantity: 1 }] });
    expect(r.status).toBe(404);
  });

  it('answers 404 for a site without a shop', async () => {
    await getData().stores.update('tenant-a', 'store-a', { shopEnabled: false });
    const r = await place(host, { ...customer, lines: [{ productId: 'mr-1', quantity: 1 }] });
    expect(r.status).toBe(404);
  });

  it('refuses a hidden product with its name and 400', async () => {
    const data = getData();
    const name = (await data.shop.products('tenant-a', 'store-a')).find((p) => p.id === 'mr-1')!.name;
    await data.shop.updateProduct('tenant-a', 'store-a', 'mr-1', { hidden: true });
    const r = await place(host, { ...customer, lines: [{ productId: 'mr-1', quantity: 1 }] });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain(name);
  });

  it('refuses a deleted product with its name and 400', async () => {
    const data = getData();
    const made = await data.shop.createProduct('tenant-a', 'store-a', { title: 'Mug', price: 5 });
    await data.shop.removeProduct('tenant-a', 'store-a', made.id);
    const r = await place(host, { ...customer, lines: [{ productId: made.id, quantity: 1 }] });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('Mug is no longer available');
  });
});

describe('POST /api/shop/orders while the site is closed', () => {
  const close = async (storeId = 'store-a', tenant = 'tenant-a') => {
    const data = getData();
    await data.stores.updateSettings(tenant, storeId, { maintenance: { enabled: true } }, 'user');
    await data.publish.create(tenant, storeId, 'user', { settings: true });
  };
  const order = { ...customer, lines: [{ productId: 'mr-1', quantity: 1 }] };
  const orders = async () => (await getData().shop.orders('tenant-a', 'store-a')).length;

  it('answers 503 with no cache and places nothing', async () => {
    await close();
    const r = await place(host, order);
    expect(r.status).toBe(503);
    expect(r.cache).toBe('no-store');
    expect(r.body).toEqual({ error: expect.any(String) });
    expect(await orders()).toBe(0);
  });

  it('answers 503 even for a bad order, so nothing about the shop leaks', async () => {
    await close();
    expect((await place(host, { lines: [] })).status).toBe(503);
  });

  it('does not close the shop because of a draft, or another site that is closed', async () => {
    await getData().stores.updateSettings('tenant-a', 'store-a', { maintenance: { enabled: true } }, 'user');
    expect((await place(host, order)).status).toBe(201);
    await close('store-b1', 'tenant-b');
    expect((await place(host, order)).status).toBe(201);
  });

  it('places orders again after the site is open', async () => {
    await close();
    await getData().stores.updateSettings('tenant-a', 'store-a', { maintenance: { enabled: false } }, 'user');
    await getData().publish.create('tenant-a', 'store-a', 'user', { settings: true });
    expect((await place(host, order)).status).toBe(201);
  });
});


describe('POST /api/shop/orders on a site that was never published', () => {
  it('answers a plain 404 and places nothing', async () => {
    const data = getData();
    const made = await data.stores.create('tenant-a', { name: 'Draft', subdomain: 'draft-shop', templateId: 'tpl-fashion' }, 'user');
    await data.stores.update('tenant-a', made.id, { shopEnabled: true });
    const r = await place('draft-shop.localhost:3100', { ...customer, lines: [{ productId: 'mr-1', quantity: 1 }] });
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: 'Not found' });
    expect(await data.shop.orders('tenant-a', made.id)).toHaveLength(0);
  });
});
