import { describe, expect, it } from 'vitest';
import { createMockData, ForbiddenError, ValidationError, type DataStore } from './index';

const tenant = 'tenant-b';
const site = 'store-b1';
const source = { workgroupId: 'wg-1', collectionId: 'col-1' };
const item = (id: string, price: number, name = `Item ${id}`) => ({ id, sku: `SKU-${id}`, name, price });
const priceOf = async (data: DataStore, id: string) => (await data.shop.products(tenant, site)).find((p) => p.id === `oms-${id}`)?.price.amount;
const platformIds = async (data: DataStore) => (await data.shop.products(tenant, site)).filter((p) => p.id.startsWith('oms-')).map((p) => p.id);

describe('platform sync', () => {
  it('adds the products of the collection with their prices', async () => {
    const data = createMockData();
    await data.shop.setPlatformSource(tenant, site, source);
    expect(await data.shop.syncPlatform(tenant, site, [item('a', 280), item('b', 120)])).toEqual({ added: 2, updated: 0, removed: 0 });
    expect(await platformIds(data)).toEqual(['oms-a', 'oms-b']);
    expect(await priceOf(data, 'a')).toBe(280);
  });

  it('follows a price and a name changed on the platform, and does nothing when nothing changed', async () => {
    const data = createMockData();
    await data.shop.setPlatformSource(tenant, site, source);
    await data.shop.syncPlatform(tenant, site, [item('a', 280)]);
    expect(await data.shop.syncPlatform(tenant, site, [item('a', 280)])).toEqual({ added: 0, updated: 0, removed: 0 });
    expect(await data.shop.syncPlatform(tenant, site, [item('a', 320, 'Renamed')])).toEqual({ added: 0, updated: 1, removed: 0 });
    expect(await priceOf(data, 'a')).toBe(320);
    expect((await data.shop.products(tenant, site)).find((p) => p.id === 'oms-a')?.name).toBe('Renamed');
  });

  it('removes what left the collection and keeps the other products of the site', async () => {
    const data = createMockData();
    const before = (await data.shop.products(tenant, site)).filter((p) => !p.id.startsWith('oms-')).map((p) => p.id);
    await data.shop.setPlatformSource(tenant, site, source);
    await data.shop.syncPlatform(tenant, site, [item('a', 280), item('b', 120)]);
    expect(await data.shop.syncPlatform(tenant, site, [item('b', 120)])).toEqual({ added: 0, updated: 0, removed: 1 });
    expect(await platformIds(data)).toEqual(['oms-b']);
    expect((await data.shop.products(tenant, site)).filter((p) => !p.id.startsWith('oms-')).map((p) => p.id)).toEqual(before);
  });

  it('ignores an item without a valid id or price', async () => {
    const data = createMockData();
    await data.shop.setPlatformSource(tenant, site, source);
    expect(await data.shop.syncPlatform(tenant, site, [item('bad id!', 10), item('zero', 0), item('ok', 5)])).toEqual({ added: 1, updated: 0, removed: 0 });
  });

  it('needs a source, a shop and the owner', async () => {
    const data = createMockData();
    await expect(data.shop.syncPlatform(tenant, site, [item('a', 1)])).rejects.toBeInstanceOf(ValidationError);
    await expect(data.shop.setPlatformSource(tenant, site, { workgroupId: 'x y', collectionId: 'c' })).rejects.toBeInstanceOf(ValidationError);
    await expect(data.shop.setPlatformSource('tenant-a', site, source)).rejects.toBeInstanceOf(ForbiddenError);
    await data.shop.setPlatformSource(tenant, site, source);
    await expect(data.shop.syncPlatform('tenant-a', site, [item('a', 1)])).rejects.toBeInstanceOf(ForbiddenError);
    expect((await data.shop.setPlatformSource(tenant, site, null)).platformSource).toBeUndefined();
  });
});
