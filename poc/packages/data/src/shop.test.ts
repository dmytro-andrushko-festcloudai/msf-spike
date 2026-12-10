import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError, createMockData, seedState } from './index';

const tenant = 'tenant-b';
const demoSite = 'store-b1';
const otherSite = 'store-b2';

const byId = <T extends { id: string }>(list: T[], id: string): T => {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};

describe('shop catalogs and product content', () => {
  it('resolves override over shared over catalog', async () => {
    const data = createMockData();
    await data.shop.updateProduct(tenant, demoSite, 'p-1', { shared: { title: 'A' }, override: { title: 'B' } });
    expect(byId(await data.shop.products(tenant, demoSite), 'p-1').name).toBe('B');
    expect(byId(await data.shop.products(tenant, otherSite), 'p-1').name).toBe('A');
    const catalogName = (await data.catalog.products('col-demo')).find((p) => p.id === 'p-2')!.name;
    expect(byId(await data.shop.products(tenant, otherSite), 'p-2').name).toBe(catalogName);
  });

  it('hides a product on one site only', async () => {
    const data = createMockData();
    await data.shop.updateProduct(tenant, demoSite, 'p-3', { override: { hidden: true } });
    expect(byId(await data.shop.products(tenant, demoSite), 'p-3').visible).toBe(false);
    expect(byId(await data.shop.products(tenant, otherSite), 'p-3').visible).toBe(true);
  });

  it('empty string resets a field', async () => {
    const data = createMockData();
    await data.shop.updateProduct(tenant, demoSite, 'p-1', { shared: { title: 'A' }, override: { title: 'B' } });
    const reset = await data.shop.updateProduct(tenant, demoSite, 'p-1', { override: { title: '' } });
    expect(reset.name).toBe('A');
    expect(reset.override).toEqual({});
  });

  it('rejects a javascript: image and leaves the product as it was', async () => {
    const data = createMockData();
    await expect(
      data.shop.updateProduct(tenant, demoSite, 'p-1', { shared: { imageUrl: 'javascript:alert(1)' } }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(byId(await data.shop.products(tenant, demoSite), 'p-1').imageUrl).toMatch(/^https:\/\/picsum/);
  });

  it('rejects an unknown patch field', async () => {
    const data = createMockData();
    await expect(data.shop.updateProduct(tenant, demoSite, 'p-1', { stock: 5 })).rejects.toBeInstanceOf(ValidationError);
  });

  it('404 for a product outside the site catalog', async () => {
    const data = createMockData();
    await expect(data.shop.updateProduct(tenant, demoSite, 'c-1', {})).rejects.toBeInstanceOf(NotFoundError);
    const products = await data.shop.products(tenant, demoSite);
    expect(products).toHaveLength(24);
    expect(products.some((p) => p.id.startsWith('c-'))).toBe(false);
  });

  it('another tenant gets ForbiddenError', async () => {
    const data = createMockData();
    await expect(data.shop.products('tenant-a', demoSite)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(data.shop.updateProduct('tenant-a', demoSite, 'p-1', {})).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('create takes catalogId, empty for none, and refuses an unknown one', async () => {
    const data = createMockData();
    const template = (await data.stores.listTemplates())[0]!.id;
    expect((await data.catalog.list()).map((c) => c.id)).toEqual(['col-demo', 'col-coffee']);

    const coffee = await data.stores.create('tenant-b', { name: 'Coffee shop', subdomain: 'coffee-x', templateId: template, catalogId: 'col-coffee' });
    expect(coffee.collectionId).toBe('col-coffee');

    const none = await data.stores.create('tenant-b', { name: 'No products shop', subdomain: 'none-x', templateId: template, catalogId: '' });
    expect(none.collectionId).toBe('');

    await expect(
      data.stores.create('tenant-b', { name: 'X', subdomain: 'bad-x', templateId: template, catalogId: 'nope' }),
    ).rejects.toBeInstanceOf(ValidationError);

    const off = await data.stores.update('tenant-b', coffee.id, { catalogId: '' });
    expect(off.collectionId).toBe('');
    expect(await data.shop.products('tenant-b', coffee.id)).toEqual([]);
  });

  it('loads a state file without shop fields', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'poc-shop-')), 'state.json');
    const seeded = seedState();
    const legacy = {
      ...seeded,
      products: seeded.products.map((x) => ({ id: x.id, collectionId: x.collectionId, name: x.name, price: x.price, imageUrl: x.imageUrl })),
      catalogs: undefined,
      content: undefined,
      overrides: undefined,
    };
    writeFileSync(path, JSON.stringify(legacy));

    const products = await createMockData({ statePath: path }).shop.products(tenant, demoSite);
    expect(products).toHaveLength(24);
    expect(products.every((p) => p.visible)).toBe(true);
    expect(byId(products, 'p-1').sku).toBe('p-1');
  });
});

describe('reserved page slugs', () => {
  it('refuses the slugs the shop routes own', async () => {
    const data = createMockData();
    for (const slug of ['cart', 'p', 'api']) {
      await expect(data.pages.create(tenant, demoSite, { slug, locale: 'uk', title: 'X' })).rejects.toThrow(ValidationError);
    }
  });
});

describe('shop support', () => {
  const input = (subdomain: string, templateId: string, catalogId?: string) => ({
    name: subdomain,
    subdomain,
    templateId,
    ...(catalogId === undefined ? {} : { catalogId }),
  });

  it('opens a shop only on a server site', async () => {
    const data = createMockData();
    const shop = await data.stores.create(tenant, input('with-shop', 'tpl-fashion', 'col-coffee'), 'user-b');
    expect(shop.collectionId).toBe('col-coffee');
    expect(shop.serveType).toBe('dynamic');
    await expect(data.stores.create(tenant, { ...input('static-shop', 'tpl-business', 'col-demo'), serveType: 'static' }, 'user-b'))
      .rejects.toBeInstanceOf(ValidationError);
  });

  it('a template without the Shop badge can still get a shop when the switch is on', async () => {
    const data = createMockData();
    const blog = await data.stores.create(tenant, input('blog-shop', 'tpl-blog', 'col-demo'), 'user-b');
    expect(blog.collectionId).toBe('col-demo');
    expect(blog.serveType).toBe('dynamic');
  });

  it('a site made with the shop switched off is static and has no catalog', async () => {
    const data = createMockData();
    const off = await data.stores.create(tenant, { ...input('plain-fashion', 'tpl-fashion'), serveType: 'static' }, 'user-b');
    expect(off.serveType).toBe('static');
    expect(off.collectionId).toBe('');
    const blog = await data.stores.create(tenant, { ...input('plain-blog', 'tpl-blog'), serveType: 'static' }, 'user-b');
    expect(blog.serveType).toBe('static');
    expect(blog.collectionId).toBe('');
  });

  it('a catalog on a static site turns it dynamic, and turning the shop off keeps it dynamic', async () => {
    const data = createMockData();
    const on = await data.stores.update(tenant, 'site-b4', { catalogId: 'col-demo' }, 'user-b');
    expect(on.collectionId).toBe('col-demo');
    expect(on.serveType).toBe('dynamic');
    const off = await data.stores.update(tenant, 'site-b4', { catalogId: '' }, 'user-b');
    expect(off.collectionId).toBe('');
    expect(off.serveType).toBe('dynamic');
  });

  it('adds the templates without a shop to a state file written before shop support', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-data-')), 'state.json');
    const old = seedState();
    for (const id of ['tpl-blog', 'tpl-event']) {
      delete old.stores[id];
      delete old.versions[id];
    }
    for (const store of Object.values(old.stores)) delete (store as { supportsShop?: boolean }).supportsShop;
    writeFileSync(statePath, JSON.stringify(old));
    const data = createMockData({ statePath });
    const templates = await data.stores.listTemplates();
    expect(templates.filter((t) => t.supportsShop).map((t) => t.id).sort()).toEqual(['tpl-fashion', 'tpl-grocery']);
    expect(templates.map((t) => t.id)).toContain('tpl-event');
    expect((await data.pages.list('platform', 'tpl-event')).map((p) => p.slug).sort()).toEqual(['contact', 'home']);
  });
});
