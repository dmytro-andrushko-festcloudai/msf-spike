import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError, ConflictError, createMockData, seedState, type DataStore } from './index';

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
const DRINKS = ['dr-1', 'dr-2', 'dr-3', 'dr-4', 'dr-5'];
const tmpState = () => join(mkdtempSync(join(tmpdir(), 'state-')), 'state.json');

describe('linked products', () => {
  it('lists the seeded imports with platform values', async () => {
    const data = createMockData();
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    expect(await ids(data)).toEqual(GROCERY);
    expect(await find(data, 'gr-1')).toEqual({
      id: 'gr-1',
      sku: platform.sku,
      name: platform.name,
      description: platform.description,
      imageUrl: platform.imageUrl,
      price: { amount: platform.price, currency: 'UAH' },
      visible: true,
      catalogId: 'col-grocery',
      platformProductId: 'gr-1',
      platform: { title: platform.name, description: platform.description, imageUrl: platform.imageUrl },
      custom: {},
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
    for (const patch of [{ price: 0 }, { price: { amount: 1, extra: 1 } }, { sku: 'X' }, { imageUrl: 'javascript:alert(1)' }, { stock: 1 }, { hidden: 'yes' }, { title: 'x'.repeat(121) }]) {
      await expect(data.shop.updateProduct(tenant, site, 'gr-1', patch)).rejects.toThrow(ValidationError);
    }
    await expect(data.shop.updateProduct(tenant, site, 'dr-1', {})).rejects.toThrow(NotFoundError);
  });
});

describe('one-time import', () => {
  it('copies a catalog once, and the platform changes nothing afterwards', async () => {
    const path = tmpState();
    const data = createMockData({ statePath: path });
    expect((await data.shop.importCatalogs(tenant, site, ['col-drinks', 'col-grocery'])).map((p) => p.id)).toEqual(DRINKS);
    expect(await data.shop.importCatalogs(tenant, site, ['col-drinks'])).toEqual([]);

    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const first = raw.products.find((p: { id: string }) => p.id === 'dr-1');
    raw.products.push({ ...first, id: 'dr-6', sku: 'DRK-006' });
    writeFileSync(path, JSON.stringify(raw));
    expect(await ids(data)).toEqual([...GROCERY, ...DRINKS]);
    expect((await data.shop.platformProducts(tenant, site)).find((p) => p.id === 'dr-6')!.onSite).toBe(false);
  });

  it('adds single products and skips what the site has by platform id or sku', async () => {
    const data = createMockData();
    await data.shop.createProduct(tenant, site, { ...mug, sku: 'ZZZ' });
    const path = tmpState();
    const seeded = seedState();
    seeded.products.find((p) => p.id === 'dr-1')!.sku = seeded.products.find((p) => p.id === 'gr-1')!.sku.toLowerCase();
    writeFileSync(path, JSON.stringify(seeded));
    const clash = createMockData({ statePath: path });
    expect((await clash.shop.addPlatformProducts(tenant, site, ['dr-1', 'dr-2', 'gr-1'])).map((p) => p.id)).toEqual(['dr-2']);
    expect((await clash.shop.importCatalogs(tenant, site, ['col-drinks'])).map((p) => p.id)).toEqual(['dr-3', 'dr-4', 'dr-5']);
    await expect(data.shop.addPlatformProducts(tenant, site, ['nope'])).rejects.toThrow(NotFoundError);
    await expect(data.shop.addPlatformProducts(tenant, site, [])).rejects.toThrow(ValidationError);
    await expect(data.shop.importCatalogs(tenant, site, ['col-nope'])).rejects.toThrow(NotFoundError);
  });

  it('marks what the pickers cannot import again', async () => {
    const data = createMockData();
    const offers = await data.shop.platformProducts(tenant, site);
    expect(offers).toHaveLength(25);
    expect(offers.find((p) => p.id === 'gr-1')!.onSite).toBe(true);
    expect(offers.find((p) => p.id === 'dr-1')!.onSite).toBe(false);
  });
});

describe('remove', () => {
  it('removes any product for good, and an import brings a linked one back', async () => {
    const data = createMockData();
    const own = await data.shop.createProduct(tenant, site, mug);
    await data.shop.removeProduct(tenant, site, 'gr-1');
    await data.shop.removeProduct(tenant, site, own.id);
    await data.stores.update(tenant, site, { shopEnabled: false });
    await data.stores.update(tenant, site, { shopEnabled: true });
    expect(await ids(data)).toEqual(GROCERY.slice(1));
    expect((await data.shop.addPlatformProducts(tenant, site, ['gr-1']))[0]!.id).toBe('gr-1');
  });

  it('keeps past orders and refuses a cart that holds a removed product by name', async () => {
    const data = createMockData();
    const own = await data.shop.createProduct(tenant, site, mug);
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    await order(data, own.id);
    await data.shop.removeProduct(tenant, site, own.id);
    await data.shop.removeProduct(tenant, site, 'gr-1');
    await expect(order(data, own.id)).rejects.toThrow('Mug is no longer available');
    await expect(order(data, 'gr-1')).rejects.toThrow(`${platform.name} is no longer available`);
    expect((await data.shop.orders(tenant, site))[0]!.lines[0]).toMatchObject({ name: 'Mug', price: 12.5 });
  });
});

describe('site prices', () => {
  it('starts from the platform price and changes on one site only', async () => {
    const data = createMockData();
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    expect(await find(data, 'gr-1')).toMatchObject({ price: { amount: platform.price, currency: 'UAH' } });
    const set = await data.shop.updateProduct(tenant, site, 'gr-1', { price: { amount: 7.5, compareAt: 9 } });
    expect(set).toMatchObject({ price: { amount: 7.5, currency: 'UAH' }, compareAt: { amount: 9 } });
    expect(await find(data, 'gr-1', other)).toMatchObject({ price: { amount: platform.price } });
    expect((await order(data, 'gr-1')).lines[0]!.price).toBe(7.5);
  });

  it('refuses a bad price and a null price on any product', async () => {
    const data = createMockData();
    const made = await data.shop.createProduct(tenant, site, mug);
    for (const price of [0, -1, 1.234, { amount: 0 }, { amount: 5, compareAt: 5 }, { amount: 5, currency: 'X' }, 'x']) {
      await expect(data.shop.updateProduct(tenant, site, 'gr-1', { price })).rejects.toThrow(ValidationError);
    }
    await expect(data.shop.updateProduct(tenant, site, made.id, { price: null, title: 'Changed' })).rejects.toThrow(ValidationError);
    await expect(data.shop.updateProduct(tenant, site, 'gr-1', { price: null })).rejects.toThrow(ValidationError);
    expect(await find(data, made.id)).toMatchObject({ name: 'Mug', price: { amount: 12.5 } });
  });

  it('keeps the site prices on unlink and starts again from the platform when the product is added anew', async () => {
    const data = createMockData();
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    await data.shop.updateProduct(tenant, site, 'gr-1', { price: { amount: 7.5 } });
    expect(await data.shop.unlinkProduct(tenant, site, 'gr-1')).toMatchObject({ price: { amount: 7.5 } });
    await data.shop.removeProduct(tenant, site, 'gr-1');
    const [again] = await data.shop.addPlatformProducts(tenant, site, ['gr-1']);
    expect(again).toMatchObject({ price: { amount: platform.price } });
  });

  it('copies the price and the old price to another site together with a linked product', async () => {
    const data = createMockData();
    await data.shop.importCatalogs(tenant, other, ['col-drinks']);
    await data.shop.updateProduct(tenant, other, 'dr-1', { price: { amount: 3, compareAt: 5 } });
    const [added] = await data.shop.importProducts(tenant, site, other, ['dr-1']);
    expect(added).toMatchObject({ platformProductId: 'dr-1', price: { amount: 3 }, compareAt: { amount: 5 } });
    await data.shop.updateProduct(tenant, other, 'dr-1', { price: { amount: 4 } });
    expect(await find(data, 'dr-1')).toMatchObject({ price: { amount: 3 } });
  });

  it('uses the currency of the site settings for a new price', async () => {
    const path = tmpState();
    const state = seedState();
    state.stores[site]!.settings.currency = 'EUR';
    writeFileSync(path, JSON.stringify(state));
    const data = createMockData({ statePath: path });
    expect(await data.shop.createProduct(tenant, site, mug)).toMatchObject({ price: { amount: 12.5, currency: 'EUR' } });
    expect(await find(data, 'gr-1')).toMatchObject({ price: { currency: 'EUR' } });
  });
});

describe('own products and clones', () => {
  it('creates with the next free sku and validates the fields', async () => {
    const data = createMockData();
    expect(await data.shop.nextSku(tenant, site)).toBe('OWN-001');
    const first = await data.shop.createProduct(tenant, site, { ...mug, description: ' Blue ', imageUrl: '' });
    expect(first).toMatchObject({ sku: 'OWN-001', name: 'Mug', description: 'Blue', imageUrl: '', price: { amount: 12.5, currency: 'UAH' }, catalogId: '', custom: {} });
    expect(first.platformProductId).toBeUndefined();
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

  it('creates with an old price that must be above the price', async () => {
    const data = createMockData();
    const made = await data.shop.createProduct(tenant, site, { ...mug, compareAt: 20 });
    expect(made).toMatchObject({ price: { amount: 12.5 }, compareAt: { amount: 20 } });
    await expect(data.shop.createProduct(tenant, site, { ...mug, compareAt: 12.5 })).rejects.toThrow(ValidationError);
  });

  it('refuses a taken sku, ignoring case, and does not let it change later', async () => {
    const data = createMockData();
    const made = await data.shop.createProduct(tenant, site, { ...mug, sku: 'Mug-1' });
    for (const sku of ['mug-1', 'drk-001']) {
      await expect(data.shop.createProduct(tenant, site, { ...mug, sku })).rejects.toThrow(ConflictError);
    }
    await expect(data.shop.updateProduct(tenant, site, made.id, { sku: 'NEW' })).rejects.toThrow(ValidationError);
    const edited = await data.shop.updateProduct(tenant, site, made.id, { title: 'Cup', price: 3, imageUrl: '/a.png' });
    expect(edited).toMatchObject({ name: 'Cup', price: { amount: 3 }, imageUrl: '/a.png' });
    await expect(data.shop.updateProduct(tenant, site, made.id, { title: '' })).rejects.toThrow(ValidationError);
  });

  it('a clone from this site, the platform or another site is an independent own product', async () => {
    const data = createMockData();
    await data.shop.updateProduct(tenant, other, 'gr-2', { title: 'Theirs' });
    const sources = [
      await find(data, 'gr-1'),
      (await data.shop.platformProducts(tenant, site)).find((p) => p.id === 'dr-1')!,
      (await data.shop.importable(tenant, site, other)).find((p) => p.id === 'gr-2')!,
    ];
    for (const source of sources) {
      const { name: title, description, imageUrl } = source;
      const price = typeof source.price === 'number' ? source.price : source.price.amount;
      const sku = await data.shop.nextSku(tenant, site);
      const clone = await data.shop.createProduct(tenant, site, { title, description, imageUrl, price, sku });
      expect(clone).toMatchObject({ name: title, description, imageUrl, price: { amount: price }, sku });
      expect(clone.platformProductId).toBeUndefined();
      expect(clone.id).not.toBe(source.id);
    }
    expect(await ids(data)).toHaveLength(GROCERY.length + 3);
    expect((await find(data, 'gr-1')).sku).toBe('GRC-001');
  });
});

describe('unlink from platform', () => {
  it('freezes the shown values under the same id with an own sku, on this site only', async () => {
    const data = createMockData();
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    await data.shop.updateProduct(tenant, site, 'gr-1', { title: 'Mine' });
    const own = await data.shop.unlinkProduct(tenant, site, 'gr-1');
    expect(own).toMatchObject({ id: 'gr-1', sku: 'OWN-001', name: 'Mine', description: platform.description, imageUrl: platform.imageUrl, price: { amount: platform.price } });
    expect(own.platformProductId).toBeUndefined();
    expect(await find(data, 'gr-1', other)).toMatchObject({ platformProductId: 'gr-1' });
    await expect(data.shop.unlinkProduct(tenant, site, 'gr-1')).rejects.toThrow(ConflictError);
  });

  it('lets the platform product be imported again beside the copy, also after the copy is deleted', async () => {
    const data = createMockData();
    await data.shop.unlinkProduct(tenant, site, 'gr-1');
    const [again] = await data.shop.addPlatformProducts(tenant, site, ['gr-1']);
    expect(again!.id).not.toBe('gr-1');
    await data.shop.removeProduct(tenant, site, again!.id);
    await data.shop.removeProduct(tenant, site, 'gr-1');
    const [third] = await data.shop.addPlatformProducts(tenant, site, ['gr-1']);
    expect(third!.id).not.toBe('gr-1');
    await expect(order(data, 'gr-1')).rejects.toThrow(ValidationError);
  });
});

describe('import from another site', () => {
  const setup = async () => {
    const data = createMockData();
    await data.shop.importCatalogs(tenant, other, ['col-drinks']);
    await data.shop.updateProduct(tenant, other, 'dr-1', { title: 'Their drink', hidden: true });
    const theirs = await data.shop.createProduct(tenant, other, { ...mug, sku: 'MUG' });
    return { data, theirs };
  };

  it('links a platform product with the donor values, and skips what is already here', async () => {
    const { data } = await setup();
    const added = await data.shop.importProducts(tenant, site, other, ['dr-1', 'gr-1']);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ id: 'dr-1', platformProductId: 'dr-1', name: 'Their drink', visible: true });
    await data.shop.updateProduct(tenant, site, 'dr-1', { title: 'Here' });
    expect((await find(data, 'dr-1', other)).name).toBe('Their drink');
    expect(await data.shop.importProducts(tenant, site, other, ['dr-1'])).toEqual([]);
  });

  it('copies an own product, keeping its sku while it is free', async () => {
    const { data, theirs } = await setup();
    const [copy] = await data.shop.importProducts(tenant, site, other, [theirs.id]);
    expect(copy).toMatchObject({ sku: 'MUG', name: 'Mug', price: { amount: 12.5 } });
    expect(copy!.id).not.toBe(theirs.id);
    expect((await data.shop.importable(tenant, site, other)).find((p) => p.id === theirs.id)!.onSite).toBe(true);
    expect(await data.shop.importProducts(tenant, site, other, [theirs.id])).toEqual([]);
    await data.shop.updateProduct(tenant, site, copy!.id, { title: 'Changed' });
    const [second] = await data.shop.importProducts(tenant, site, other, [theirs.id]);
    expect(second!.sku).toBe('OWN-001');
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
    const calls = [
      data.shop.products('tenant-a', site),
      data.shop.nextSku('tenant-a', site),
      data.shop.createProduct('tenant-a', site, mug),
      data.shop.updateProduct('tenant-a', site, 'gr-1', {}),
      data.shop.unlinkProduct('tenant-a', site, 'gr-1'),
      data.shop.removeProduct('tenant-a', site, 'gr-1'),
      data.shop.platformProducts('tenant-a', site),
      data.shop.addPlatformProducts('tenant-a', site, ['dr-1']),
      data.shop.importCatalogs('tenant-a', site, ['col-drinks']),
      data.shop.importable(tenant, site, 'store-a'),
      data.shop.importProducts(tenant, site, 'store-a', ['mr-1']),
      data.shop.importProducts('tenant-a', 'store-a', site, ['gr-1']),
      data.shop.placeOrder('tenant-a', site, { ...buyer, lines: [{ productId: 'gr-1', quantity: 1 }] }),
    ];
    for (const call of calls) await expect(call).rejects.toThrow(ForbiddenError);
    await expect(order(data, 'mr-1')).rejects.toThrow(ValidationError);
  });
});

describe('state files', () => {
  const write = (state: unknown) => {
    const path = tmpState();
    writeFileSync(path, JSON.stringify(state));
    return path;
  };
  /** A state as written before sites had their own products. */
  const legacy = (catalogs: Record<string, string> = {}) => {
    const { storeProducts: _, retiredProducts: __, ...old } = seedState();
    const stores = Object.fromEntries(
      Object.values(old.stores).map(({ shopEnabled, ...s }) => [
        s.id,
        { ...s, collectionId: catalogs[s.id] ?? (shopEnabled ? (s.id.startsWith('store-b') || s.id === 'tpl-grocery' ? 'col-grocery' : 'col-merch') : '') },
      ]),
    );
    return { ...old, stores } as Record<string, any>;
  };

  it('merges catalogs, shared content and site overrides into the products of each site', async () => {
    const old = legacy();
    old.stores[site].extraCollectionIds = ['col-drinks'];
    const path = write({
      ...old,
      content: { 'tenant-b\u0000gr-1': { title: 'Shared', description: 'Text', imageUrl: '/s.png' } },
      overrides: { 'store-b1\u0000gr-1': { title: 'Here' }, 'store-b1\u0000gr-2': { hidden: true } },
    });
    const data = createMockData({ statePath: path });
    expect((await data.stores.get(tenant, site)).shopEnabled).toBe(true);
    expect(await ids(data)).toEqual([...GROCERY, ...DRINKS]);
    expect(await find(data, 'gr-1')).toMatchObject({ name: 'Here', description: 'Text', imageUrl: '/s.png', platformProductId: 'gr-1' });
    expect((await find(data, 'gr-2')).visible).toBe(false);
    expect(await find(data, 'gr-1', other)).toMatchObject({ name: 'Shared', description: 'Text' });
    await data.shop.updateProduct(tenant, site, 'gr-3', { hidden: true });
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    expect(saved.content).toBeUndefined();
    expect(saved.overrides).toBeUndefined();
    expect(saved.stores[site].collectionId).toBeUndefined();
    expect(saved.stores[site].extraCollectionIds).toBeUndefined();
    expect(await find(createMockData({ statePath: path }), 'gr-1')).toMatchObject({ name: 'Here' });
  });

  it('keeps overrides of a site whose shop is off', async () => {
    const data = createMockData({
      statePath: write({ ...legacy({ [site]: '' }), content: {}, overrides: { 'store-b1\u0000gr-1': { hidden: true } } }),
    });
    expect((await data.stores.get(tenant, site)).shopEnabled).toBe(false);
    await data.stores.update(tenant, site, { shopEnabled: true });
    expect((await find(data, 'gr-1')).visible).toBe(false);
  });

  it('reads the earlier per-site rows, without bringing back an unlinked product', async () => {
    const old = legacy();
    old.storeProducts = {
      [site]: [
        { id: 'gr-1', storeId: site, sku: 'OWN-001', title: 'Mine', price: 1, originPlatformProductId: 'gr-1', addedIndividually: true, hidden: false },
        { id: 'dr-1', storeId: site, platformProductId: 'dr-1', addedIndividually: true, hidden: false },
      ],
    };
    const data = createMockData({ statePath: write(old) });
    expect(await ids(data)).toEqual(['gr-1', 'dr-1', 'gr-2', 'gr-3', 'gr-4', 'gr-5']);
    expect((await find(data, 'gr-1')).platformProductId).toBeUndefined();
  });

  it('loads a state without productPrices', async () => {
    const { productPrices: _, ...old } = seedState() as Record<string, any>;
    old.storeProducts[site].push({ id: 'own-old', storeId: site, sku: 'OWN-001', title: 'Old mug', price: 4.5, hidden: false });
    const path = write(old);
    const data = createMockData({ statePath: path });
    const platform = (await data.catalog.products('col-grocery'))[0]!;
    expect(await find(data, 'own-old')).toMatchObject({ name: 'Old mug', price: { amount: 4.5, currency: 'UAH' } });
    expect(await find(data, 'gr-1')).toMatchObject({ price: { amount: platform.price } });
    await data.shop.updateProduct(tenant, site, 'gr-2', { hidden: true });
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    expect(saved.productPrices.filter((x: { productId: string }) => x.productId === 'own-old')).toHaveLength(1);
    expect(saved.storeProducts[site].find((r: { id: string }) => r.id === 'own-old').price).toBeUndefined();
    expect((await order(createMockData({ statePath: path }), 'own-old')).total).toBe(4.5);
  });

  it('forgets the products of a removed site', async () => {
    const path = write(seedState());
    const data = createMockData({ statePath: path });
    await data.stores.remove(tenant, site);
    expect(JSON.parse(readFileSync(path, 'utf8')).storeProducts[site]).toBeUndefined();
  });
});
