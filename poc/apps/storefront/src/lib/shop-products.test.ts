import { beforeEach, describe, expect, it } from 'vitest';
import { getData } from './data';
import { productContextOf, siteShopOf } from './shop-products';

const tenant = 'tenant-a';
const storeId = 'store-a';

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('siteShopOf', () => {
  it('lists the visible products of a shop site with their shown names', async () => {
    const data = getData();
    await data.shop.updateProduct(tenant, storeId, 'mr-1', { title: 'Renamed' });
    await data.shop.updateProduct(tenant, storeId, 'mr-2', { hidden: true });
    const site = await siteShopOf(await data.stores.get(tenant, storeId));
    expect(site.shop).toBe(true);
    expect(site.products.find((p) => p.id === 'mr-1')!.name).toBe('Renamed');
    expect(site.products.some((p) => p.id === 'mr-2')).toBe(false);
  });

  it('is not a shop and lists nothing with the shop off', async () => {
    const data = getData();
    const store = await data.stores.update(tenant, storeId, { shopEnabled: false });
    expect(await siteShopOf(store)).toEqual({ shop: false, products: [] });
  });
});

describe('productContextOf', () => {
  it('names the collection of a linked product after its catalog', async () => {
    const data = getData();
    const linked = (await data.shop.products(tenant, storeId)).find((p) => p.catalogId !== '')!;
    const catalog = (await data.catalog.list()).find((c) => c.id === linked.catalogId)!;
    expect((await productContextOf(linked)).collectionName).toBe(catalog.name);
  });

  it('has no collection for an own product', async () => {
    const data = getData();
    const own = await data.shop.createProduct(tenant, storeId, { title: 'Own', price: 5 });
    expect(await productContextOf(own)).not.toHaveProperty('collectionName');
  });
});
