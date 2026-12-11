import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  createMockData,
  seedState,
  type DataStore,
} from './index';

const tenant = 'tenant-b';
const site = 'store-b1';
const other = 'store-b2';
const buyer = { name: 'Ann', phone: '+380501234567' };

const list = (data: DataStore, id = site) => data.shop.products(tenant, id);
const find = async (data: DataStore, productId: string, id = site) => {
  const found = (await list(data, id)).find((p) => p.id === productId);
  if (!found) throw new Error(`missing ${productId}`);
  return found;
};
const ids = async (data: DataStore, id = site) => (await list(data, id)).map((p) => p.id);
const order = (data: DataStore, productId: string) =>
  data.shop.placeOrder(tenant, site, { ...buyer, lines: [{ productId, quantity: 1 }] });
const mug = { title: 'Mug', price: 12.5 };
const GROCERY = ['gr-1', 'gr-2', 'gr-3', 'gr-4', 'gr-5'];

describe('linked products', () => {
  it('lists the catalog with platform values and a stable id', async () => {
    const data = createMockData();
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    expect(await ids(data)).toEqual(GROCERY);
    expect(await find(data, 'gr-1')).toMatchObject({
      sku: platform.sku,
      name: platform.name,
      price: platform.price,
      source: 'catalog',
      catalogId: 'col-grocery',
      platformProductId: 'gr-1',
      removable: false,
      visible: true,
      custom: {},
      platform: { title: platform.name, description: platform.description, imageUrl: platform.imageUrl },
    });
  });

  it('keeps edits on one site, and an empty or platform value follows the platform again', async () => {
    const data = createMockData();
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    await data.shop.updateProduct(tenant, site, 'gr-1', { title: 'Mine', hidden: true });
    expect(await find(data, 'gr-1')).toMatchObject({ name: 'Mine', visible: false, custom: { title: 'Mine' } });
    expect(await find(data, 'gr-1', other)).toMatchObject({ name: platform.name, visible: true });
    expect(await data.shop.updateProduct(tenant, site, 'gr-1', { title: '' })).toMatchObject({ name: platform.name, custom: {} });
    const same = await data.shop.updateProduct(tenant, site, 'gr-1', { title: platform.name, imageUrl: platform.imageUrl });
    expect(same.custom).toEqual({});
  });

  it('refuses a price, an sku, a bad image and unknown fields', async () => {
    const data = createMockData();
    for (const patch of [{ price: 1 }, { sku: 'X' }, { imageUrl: 'javascript:alert(1)' }, { stock: 1 }, { hidden: 'yes' }]) {
      await expect(data.shop.updateProduct(tenant, site, 'gr-1', patch)).rejects.toThrow(ValidationError);
    }
    await expect(data.shop.updateProduct(tenant, site, 'dr-1', {})).rejects.toThrow(NotFoundError);
  });

  it('follows the platform: new catalog products appear, removed ones stop being sold', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'sync-')), 'state.json');
    const data = createMockData({ statePath: path });
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const first = raw.products.find((p: { id: string }) => p.id === 'gr-1');
    raw.products.push({ ...first, id: 'gr-6', sku: 'GRC-006' });
    raw.products = raw.products.filter((p: { id: string }) => p.id !== 'gr-2');
    writeFileSync(path, JSON.stringify(raw));
    expect(await ids(data)).toEqual(['gr-1', 'gr-3', 'gr-4', 'gr-5', 'gr-6']);
  });

  it('drops catalog products with the catalog but keeps individual and own ones', async () => {
    const data = createMockData();
    await data.stores.update(tenant, site, { extraCatalogIds: ['col-drinks'] });
    await data.shop.addPlatformProducts(tenant, site, ['bk-1']);
    const own = await data.shop.createProduct(tenant, site, mug);
    await data.stores.update(tenant, site, { extraCatalogIds: [] });
    expect(await ids(data)).toEqual([...GROCERY, 'bk-1', own.id]);
  });

  it('keeps every product while the shop is off', async () => {
    const data = createMockData();
    const own = await data.shop.createProduct(tenant, site, mug);
    await data.shop.updateProduct(tenant, site, 'gr-1', { title: 'Mine' });
    await data.stores.update(tenant, site, { catalogId: '' });
    expect(await list(data)).toEqual([]);
    await expect(data.shop.createProduct(tenant, site, mug)).rejects.toThrow(ValidationError);
    await data.stores.update(tenant, site, { catalogId: 'col-grocery' });
    expect(await ids(data)).toEqual([...GROCERY, own.id]);
    expect((await find(data, 'gr-1')).name).toBe('Mine');
  });

  it('shows one sku once: main catalog, then extra catalogs, then individual products', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'sku-')), 'state.json');
    const seeded = seedState();
    seeded.products.find((p) => p.id === 'dr-1')!.sku = seeded.products.find((p) => p.id === 'gr-1')!.sku;
    writeFileSync(path, JSON.stringify(seeded));
    const data = createMockData({ statePath: path });
    await data.stores.update(tenant, site, { extraCatalogIds: ['col-drinks'] });
    expect(await ids(data)).toEqual([...GROCERY, 'dr-2', 'dr-3', 'dr-4', 'dr-5']);
    await data.stores.update(tenant, site, { catalogId: 'col-drinks', extraCatalogIds: ['col-grocery'] });
    expect(await ids(data)).toEqual(['dr-1', 'dr-2', 'dr-3', 'dr-4', 'dr-5', 'gr-2', 'gr-3', 'gr-4', 'gr-5']);
  });
});

describe('own products', () => {
  it('creates with the next free sku and validates the fields', async () => {
    const data = createMockData();
    expect(await data.shop.nextSku(tenant, site)).toBe('OWN-001');
    const first = await data.shop.createProduct(tenant, site, { ...mug, description: ' Blue ', imageUrl: '' });
    expect(first).toMatchObject({ sku: 'OWN-001', name: 'Mug', description: 'Blue', imageUrl: '', price: 12.5, source: 'own', catalogId: '' });
    expect((await data.shop.createProduct(tenant, site, mug)).sku).toBe('OWN-002');
    expect(await data.shop.nextSku(tenant, other)).toBe('OWN-001');
    for (const bad of [
      { price: 1 },
      { title: '  ', price: 1 },
      { title: 'x'.repeat(121), price: 1 },
      { title: 'a', price: 0 },
      { title: 'a', price: 1.005 },
      { title: 'a', price: '1' },
      { title: 'a', price: 1, description: 'x'.repeat(2001) },
    ]) {
      await expect(data.shop.createProduct(tenant, site, bad)).rejects.toThrow(ValidationError);
    }
  });

  it('refuses a taken sku, ignoring case, and does not let it change later', async () => {
    const data = createMockData();
    const made = await data.shop.createProduct(tenant, site, { ...mug, sku: 'Mug-1' });
    for (const sku of ['mug-1', 'drk-001']) {
      await expect(data.shop.createProduct(tenant, site, { ...mug, sku })).rejects.toThrow(ConflictError);
    }
    await expect(data.shop.updateProduct(tenant, site, made.id, { sku: 'NEW' })).rejects.toThrow(ValidationError);
  });

  it('edits title, price and image, and requires a title', async () => {
    const data = createMockData();
    const made = await data.shop.createProduct(tenant, site, mug);
    const edited = await data.shop.updateProduct(tenant, site, made.id, { title: 'Cup', price: 3, imageUrl: '/a.png' });
    expect(edited).toMatchObject({ name: 'Cup', price: 3, imageUrl: '/a.png' });
    await expect(data.shop.updateProduct(tenant, site, made.id, { title: '' })).rejects.toThrow(ValidationError);
  });

  it('is deleted for good: the order keeps it, a cart that holds it is refused by name', async () => {
    const data = createMockData();
    const made = await data.shop.createProduct(tenant, site, mug);
    await order(data, made.id);
    await data.shop.removeProduct(tenant, site, made.id);
    expect(await ids(data)).toEqual(GROCERY);
    await expect(order(data, made.id)).rejects.toThrow('Mug is no longer available');
    expect((await data.shop.orders(tenant, site))[0]!.lines[0]).toMatchObject({ name: 'Mug', price: 12.5 });
  });
});

describe('unlink from platform', () => {
  it('freezes the shown values under the same id with an own sku, on this site only', async () => {
    const data = createMockData();
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    await data.shop.updateProduct(tenant, site, 'gr-1', { title: 'Mine' });
    const own = await data.shop.unlinkProduct(tenant, site, 'gr-1');
    expect(own).toMatchObject({
      id: 'gr-1',
      sku: 'OWN-001',
      name: 'Mine',
      description: platform.description,
      imageUrl: platform.imageUrl,
      price: platform.price,
      source: 'own',
      originPlatformProductId: 'gr-1',
      reappears: true,
    });
    expect(own.platformProductId).toBeUndefined();
    expect(await ids(data)).toEqual(['gr-2', 'gr-3', 'gr-4', 'gr-5', 'gr-1']);
    expect(await find(data, 'gr-1', other)).toMatchObject({ source: 'catalog', platformProductId: 'gr-1' });
    await expect(data.shop.unlinkProduct(tenant, site, 'gr-1')).rejects.toThrow(ConflictError);
  });

  it('is not imported again by the catalog, but can be added by hand', async () => {
    const data = createMockData();
    await data.shop.unlinkProduct(tenant, site, 'gr-1');
    await data.stores.update(tenant, site, { catalogId: '' });
    await data.stores.update(tenant, site, { catalogId: 'col-grocery' });
    expect((await list(data)).filter((p) => p.platformProductId === 'gr-1')).toEqual([]);
    const offer = (await data.shop.platformProducts(tenant, site)).find((p) => p.id === 'gr-1')!;
    expect(offer).toMatchObject({ unlinkedCopy: true, onSite: false, included: false });
    const [added] = await data.shop.addPlatformProducts(tenant, site, ['gr-1']);
    expect(added).toMatchObject({ platformProductId: 'gr-1', source: 'manual', removable: true });
    expect(added!.id).not.toBe('gr-1');
    await data.shop.removeProduct(tenant, site, added!.id);
    expect((await list(data)).filter((p) => p.platformProductId === 'gr-1')).toEqual([]);
  });

  it('brings the original back under a new id when the copy is deleted', async () => {
    const data = createMockData();
    await data.shop.unlinkProduct(tenant, site, 'gr-1');
    await data.shop.removeProduct(tenant, site, 'gr-1');
    const back = (await list(data)).find((p) => p.platformProductId === 'gr-1')!;
    expect(back.id).not.toBe('gr-1');
    expect(back.source).toBe('catalog');
    await expect(order(data, 'gr-1')).rejects.toThrow(ValidationError);
  });
});

describe('individual platform products', () => {
  it('adds a product once and removes only what no catalog holds', async () => {
    const data = createMockData();
    const added = await data.shop.addPlatformProducts(tenant, site, ['dr-1', 'gr-1']);
    expect(added.map((p) => p.id)).toEqual(['dr-1']);
    expect(added[0]).toMatchObject({ source: 'manual', removable: true, catalogId: 'col-drinks' });
    expect(await data.shop.addPlatformProducts(tenant, site, ['dr-1'])).toEqual([]);
    await expect(data.shop.removeProduct(tenant, site, 'gr-1')).rejects.toThrow(ConflictError);
    await data.shop.removeProduct(tenant, site, 'dr-1');
    expect(await ids(data)).toEqual(GROCERY);
    await expect(data.shop.addPlatformProducts(tenant, site, ['nope'])).rejects.toThrow(NotFoundError);
    await expect(data.shop.addPlatformProducts(tenant, site, [])).rejects.toThrow(ValidationError);
  });

  it('stays when a catalog that holds it is connected and removed', async () => {
    const data = createMockData();
    await data.shop.addPlatformProducts(tenant, site, ['dr-1']);
    await data.stores.update(tenant, site, { extraCatalogIds: ['col-drinks'] });
    expect(await find(data, 'dr-1')).toMatchObject({ source: 'catalog', removable: false });
    await data.stores.update(tenant, site, { extraCatalogIds: [] });
    expect(await find(data, 'dr-1')).toMatchObject({ source: 'manual', removable: true });
  });

  it('marks what the picker cannot add', async () => {
    const data = createMockData();
    await data.shop.addPlatformProducts(tenant, site, ['dr-1']);
    const offers = await data.shop.platformProducts(tenant, site);
    expect(offers).toHaveLength(25);
    expect(offers.find((p) => p.id === 'gr-1')).toMatchObject({ included: true, onSite: true, unlinkedCopy: false });
    expect(offers.find((p) => p.id === 'dr-1')).toMatchObject({ included: false, onSite: true });
    expect(offers.find((p) => p.id === 'dr-2')).toMatchObject({ included: false, onSite: false });
  });
});

describe('import from another site', () => {
  const setup = async () => {
    const data = createMockData();
    await data.stores.update(tenant, other, { extraCatalogIds: ['col-drinks'] });
    await data.shop.updateProduct(tenant, other, 'dr-1', { title: 'Their drink', hidden: true });
    const theirs = await data.shop.createProduct(tenant, other, { ...mug, sku: 'MUG' });
    return { data, theirs };
  };

  it('links a platform product with the donor values as the start', async () => {
    const { data } = await setup();
    const [added] = await data.shop.importProducts(tenant, site, other, ['dr-1']);
    expect(added).toMatchObject({ platformProductId: 'dr-1', name: 'Their drink', visible: true, source: 'manual' });
    await data.shop.updateProduct(tenant, site, added!.id, { title: 'Here' });
    expect((await find(data, 'dr-1', other)).name).toBe('Their drink');
    await expect(data.shop.importProducts(tenant, site, other, ['dr-1'])).rejects.toThrow(ConflictError);
  });

  it('refuses a product the site already sells and writes nothing', async () => {
    const { data } = await setup();
    await expect(data.shop.importProducts(tenant, site, other, ['dr-2', 'gr-1'])).rejects.toThrow(ConflictError);
    expect(await ids(data)).toEqual(GROCERY);
  });

  it('copies an own product, keeping its sku while it is free', async () => {
    const { data, theirs } = await setup();
    const [copy] = await data.shop.importProducts(tenant, site, other, [theirs.id]);
    expect(copy).toMatchObject({ sku: 'MUG', name: 'Mug', price: 12.5, source: 'own' });
    expect(copy!.id).not.toBe(theirs.id);
    const offer = (await data.shop.importable(tenant, site, other)).find((p) => p.id === theirs.id)!;
    expect(offer.onSite).toBe(true);
    const [second] = await data.shop.importProducts(tenant, site, other, [theirs.id]);
    expect(second!.sku).toBe('OWN-001');
    await data.shop.updateProduct(tenant, site, copy!.id, { title: 'Changed' });
    expect((await find(data, theirs.id, other)).name).toBe('Mug');
  });

  it('lists the donor products with what is already here', async () => {
    const { data } = await setup();
    const offers = await data.shop.importable(tenant, site, other);
    expect(offers.find((p) => p.id === 'gr-1')!.onSite).toBe(true);
    expect(offers.find((p) => p.id === 'dr-1')!.onSite).toBe(false);
    await expect(data.shop.importable(tenant, site, site)).rejects.toThrow(ValidationError);
    await expect(data.shop.importProducts(tenant, site, other, ['missing'])).rejects.toThrow(NotFoundError);
  });
});

describe('tenant isolation', () => {
  it('never reads or writes products across tenants', async () => {
    const data = createMockData();
    const foreign = ForbiddenError;
    await expect(data.shop.products('tenant-a', site)).rejects.toThrow(foreign);
    await expect(data.shop.nextSku('tenant-a', site)).rejects.toThrow(foreign);
    await expect(data.shop.createProduct('tenant-a', site, mug)).rejects.toThrow(foreign);
    await expect(data.shop.updateProduct('tenant-a', site, 'gr-1', {})).rejects.toThrow(foreign);
    await expect(data.shop.unlinkProduct('tenant-a', site, 'gr-1')).rejects.toThrow(foreign);
    await expect(data.shop.removeProduct('tenant-a', site, 'gr-1')).rejects.toThrow(foreign);
    await expect(data.shop.platformProducts('tenant-a', site)).rejects.toThrow(foreign);
    await expect(data.shop.addPlatformProducts('tenant-a', site, ['dr-1'])).rejects.toThrow(foreign);
    await expect(data.shop.importable(tenant, site, 'store-a')).rejects.toThrow(foreign);
    await expect(data.shop.importProducts(tenant, site, 'store-a', ['mr-1'])).rejects.toThrow(foreign);
    await expect(data.shop.importProducts('tenant-a', 'store-a', site, ['gr-1'])).rejects.toThrow(foreign);
  });
});

describe('state files', () => {
  const write = (state: unknown) => {
    const path = join(mkdtempSync(join(tmpdir(), 'migrate-')), 'state.json');
    writeFileSync(path, JSON.stringify(state));
    return path;
  };

  it('merges shared content and site overrides into the products of each site', async () => {
    const { storeProducts: _, retiredProducts: __, ...old } = seedState();
    const path = write({
      ...old,
      content: { 'tenant-b\u0000gr-1': { title: 'Shared', description: 'Text', imageUrl: '/s.png' } },
      overrides: { 'store-b1\u0000gr-1': { title: 'Here' }, 'store-b1\u0000gr-2': { hidden: true } },
    });
    const data = createMockData({ statePath: path });
    expect(await find(data, 'gr-1')).toMatchObject({ name: 'Here', description: 'Text', imageUrl: '/s.png', platformProductId: 'gr-1' });
    expect((await find(data, 'gr-2')).visible).toBe(false);
    expect(await find(data, 'gr-1', other)).toMatchObject({ name: 'Shared', description: 'Text' });
    await data.shop.updateProduct(tenant, site, 'gr-3', { hidden: true });
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    expect(saved.content).toBeUndefined();
    expect(saved.overrides).toBeUndefined();
    expect(await find(createMockData({ statePath: path }), 'gr-1')).toMatchObject({ name: 'Here' });
  });

  it('keeps overrides of a site whose shop is off', async () => {
    const { storeProducts: _, retiredProducts: __, ...old } = seedState();
    old.stores[site]!.collectionId = '';
    const data = createMockData({ statePath: write({ ...old, content: {}, overrides: { 'store-b1\u0000gr-1': { hidden: true } } }) });
    await data.stores.update(tenant, site, { catalogId: 'col-grocery' });
    expect((await find(data, 'gr-1')).visible).toBe(false);
  });

  it('forgets the products of a removed site', async () => {
    const path = write(seedState());
    const data = createMockData({ statePath: path });
    await data.stores.remove(tenant, site);
    expect(JSON.parse(readFileSync(path, 'utf8')).storeProducts[site]).toBeUndefined();
  });
});
