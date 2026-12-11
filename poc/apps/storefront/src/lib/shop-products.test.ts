import { beforeEach, describe, expect, it } from 'vitest';
import { getData } from './data';
import { siteShopOf } from './shop-products';

const tenant = 'tenant-a';
const storeId = 'store-a';

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('siteShopOf', () => {
  it('lists the visible products of a shop site with their shown names', async () => {
    const data = getData();
    await data.shop.updateProduct(tenant, storeId, 'mr-1', { override: { title: 'Renamed' } });
    await data.shop.updateProduct(tenant, storeId, 'mr-2', { override: { hidden: true } });
    const site = await siteShopOf(await data.stores.get(tenant, storeId));
    expect(site.shop).toBe(true);
    expect(site.products.find((p) => p.id === 'mr-1')!.name).toBe('Renamed');
    expect(site.products.some((p) => p.id === 'mr-2')).toBe(false);
  });

  it('is not a shop and lists nothing without a catalog', async () => {
    const data = getData();
    const store = await data.stores.update(tenant, storeId, { catalogId: '' });
    expect(await siteShopOf(store)).toEqual({ shop: false, products: [] });
  });
});
