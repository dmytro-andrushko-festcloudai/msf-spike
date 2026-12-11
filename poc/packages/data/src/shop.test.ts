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
    await data.shop.updateProduct(tenant, demoSite, 'gr-1', { shared: { title: 'A' }, override: { title: 'B' } });
    expect(byId(await data.shop.products(tenant, demoSite), 'gr-1').name).toBe('B');
    expect(byId(await data.shop.products(tenant, otherSite), 'gr-1').name).toBe('A');
    const catalogName = (await data.catalog.products('col-grocery')).find((p) => p.id === 'gr-2')!.name;
    expect(byId(await data.shop.products(tenant, otherSite), 'gr-2').name).toBe(catalogName);
  });

  it('hides a product on one site only', async () => {
    const data = createMockData();
    await data.shop.updateProduct(tenant, demoSite, 'gr-3', { override: { hidden: true } });
    expect(byId(await data.shop.products(tenant, demoSite), 'gr-3').visible).toBe(false);
    expect(byId(await data.shop.products(tenant, otherSite), 'gr-3').visible).toBe(true);
  });

  it('empty string resets a field', async () => {
    const data = createMockData();
    await data.shop.updateProduct(tenant, demoSite, 'gr-1', { shared: { title: 'A' }, override: { title: 'B' } });
    const reset = await data.shop.updateProduct(tenant, demoSite, 'gr-1', { override: { title: '' } });
    expect(reset.name).toBe('A');
    expect(reset.override).toEqual({});
  });

  it('rejects a javascript: image and leaves the product as it was', async () => {
    const data = createMockData();
    await expect(
      data.shop.updateProduct(tenant, demoSite, 'gr-1', { shared: { imageUrl: 'javascript:alert(1)' } }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(byId(await data.shop.products(tenant, demoSite), 'gr-1').imageUrl).toMatch(/^https:\/\/images\.unsplash\.com/);
  });

  it('rejects an unknown patch field', async () => {
    const data = createMockData();
    await expect(data.shop.updateProduct(tenant, demoSite, 'gr-1', { stock: 5 })).rejects.toBeInstanceOf(ValidationError);
  });

  it('404 for a product outside the site catalog', async () => {
    const data = createMockData();
    await expect(data.shop.updateProduct(tenant, demoSite, 'dr-1', {})).rejects.toBeInstanceOf(NotFoundError);
    const products = await data.shop.products(tenant, demoSite);
    expect(products).toHaveLength(5);
    expect(products.some((p) => p.id.startsWith('dr-'))).toBe(false);
  });

  it('another tenant gets ForbiddenError', async () => {
    const data = createMockData();
    await expect(data.shop.products('tenant-a', demoSite)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(data.shop.updateProduct('tenant-a', demoSite, 'gr-1', {})).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('create takes catalogId, empty for none, and refuses an unknown one', async () => {
    const data = createMockData();
    const template = (await data.stores.listTemplates())[0]!.id;
    expect((await data.catalog.list()).map((c) => c.id)).toEqual(['col-drinks', 'col-souvenirs', 'col-bakery', 'col-merch', 'col-grocery']);

    const coffee = await data.stores.create('tenant-b', { name: 'Coffee shop', subdomain: 'coffee-x', templateId: template, catalogId: 'col-drinks' });
    expect(coffee.collectionId).toBe('col-drinks');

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
    expect(products).toHaveLength(5);
    expect(products.every((p) => p.visible)).toBe(true);
    expect(byId(products, 'gr-1').sku).toBe('gr-1');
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

const input = (subdomain: string, templateId: string, catalogId?: string) => ({
  name: subdomain,
  subdomain,
  templateId,
  ...(catalogId === undefined ? {} : { catalogId }),
});

describe('shop support', () => {
  it('opens a shop only on a server site', async () => {
    const data = createMockData();
    const shop = await data.stores.create(tenant, input('with-shop', 'tpl-fashion', 'col-drinks'), 'user-b');
    expect(shop.collectionId).toBe('col-drinks');
    expect(shop.serveType).toBe('dynamic');
    await expect(data.stores.create(tenant, { ...input('static-shop', 'tpl-business', 'col-grocery'), serveType: 'static' }, 'user-b'))
      .rejects.toBeInstanceOf(ValidationError);
  });

  it('a template without the Shop badge can still get a shop when the switch is on', async () => {
    const data = createMockData();
    const blog = await data.stores.create(tenant, input('blog-shop', 'tpl-blog', 'col-grocery'), 'user-b');
    expect(blog.collectionId).toBe('col-grocery');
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
    const on = await data.stores.update(tenant, 'site-b4', { catalogId: 'col-grocery' }, 'user-b');
    expect(on.collectionId).toBe('col-grocery');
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

describe('shop pages', () => {
  const draft = (data: ReturnType<typeof createMockData>, id: string, slug: string) => data.pages.getDraft(tenant, id, slug, 'uk');
  const types = async (data: ReturnType<typeof createMockData>, id: string, slug: string) =>
    (await draft(data, id, slug)).data.content.map((c) => c.type);
  const slugs = async (data: ReturnType<typeof createMockData>, id: string) =>
    (await data.pages.list(tenant, id)).map((p) => p.slug).sort();

  it('starts each template with its minimal page set', async () => {
    const data = createMockData();
    const pages = async (id: string) => (await data.pages.list('platform', id)).map((p) => p.slug).sort();
    expect(await pages('tpl-landing')).toEqual(['home']);
    expect(await pages('tpl-business')).toEqual(['about', 'contact', 'home']);
    expect(await pages('tpl-fashion')).toEqual(['contact', 'delivery', 'home']);
    expect(await pages('tpl-grocery')).toEqual(['contact', 'delivery', 'home']);
    expect(await pages('tpl-empty')).toEqual(['home']);
    expect((await data.pages.getDraft('platform', 'tpl-fashion', 'home', 'uk')).data.content.map((c) => c.type)).toContain('ProductGrid');
  });

  it('a new site with the shop on gets the shop pages whatever the template', async () => {
    const data = createMockData();
    const shop = await data.stores.create(tenant, { ...input('empty-shop', 'tpl-empty', 'col-drinks'), serveType: 'dynamic' }, 'user-b');
    expect(await slugs(data, shop.id)).toEqual(['contact', 'delivery', 'home']);
    expect(await types(data, shop.id, 'home')).toEqual(['ProductGrid']);
  });

  it('turning the shop on adds the missing pages and publishes them on a published site', async () => {
    const data = createMockData();
    await data.stores.update(tenant, 'site-b4', { catalogId: 'col-drinks' }, 'user-b');
    expect(await slugs(data, 'site-b4')).toEqual(['contact', 'delivery', 'home', 'services']);
    expect(await types(data, 'site-b4', 'home')).toEqual(['Header', 'Banner', 'RichText', 'ProductGrid', 'Footer']);
    expect(await types(data, 'site-b4', 'delivery')).toEqual(['Header', 'RichText', 'Footer']);
    expect(await data.pages.getPublished('site-b4', 'delivery', 'uk')).not.toBeNull();
    const live = await data.pages.getPublished('site-b4', 'home', 'uk');
    expect(live!.data.content.map((c) => c.type)).toContain('ProductGrid');
  });

  it('leaves unpublished home page edits unpublished', async () => {
    const data = createMockData();
    const home = await draft(data, 'site-b4', 'home');
    await data.pages.saveDraft(tenant, 'site-b4', 'home', 'uk', { ...home.data, root: { props: { title: 'Work in progress' } } }, 'editor', 'user-b');
    await data.stores.update(tenant, 'site-b4', { catalogId: 'col-drinks' }, 'user-b');
    expect(await types(data, 'site-b4', 'home')).toContain('ProductGrid');
    const live = await data.pages.getPublished('site-b4', 'home', 'uk');
    expect(live!.data.root.props.title).not.toBe('Work in progress');
    expect(live!.data.content.map((c) => c.type)).not.toContain('ProductGrid');
  });

  it('moves an old state file off the demo catalogs onto the mock ones', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'demo-')), 'state.json');
    const old = seedState();
    old.catalogs = [{ id: 'col-demo', name: 'Demo catalog' }];
    old.products = [{ id: 'p-1', collectionId: 'col-demo', sku: 'DEMO-1', name: 'Old', description: '', price: 1, imageUrl: '' }];
    old.stores['store-a']!.collectionId = 'col-demo';
    const grid = old.pages['store-a\u0000home\u0000uk']![0]!.data.content.find((c) => c.type === 'ProductGrid')!;
    Object.assign(grid.props, { collectionId: 'col-demo' });
    writeFileSync(statePath, JSON.stringify(old));
    const data = createMockData({ statePath });
    expect((await data.catalog.list()).map((c) => c.id)).toEqual(['col-drinks', 'col-souvenirs', 'col-bakery', 'col-merch', 'col-grocery']);
    expect(await data.catalog.products('col-demo')).toEqual([]);
    expect((await data.stores.get('tenant-a', 'store-a')).collectionId).toBe('col-merch');
    const home = await data.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    expect(JSON.stringify(home.data)).not.toContain('col-demo');
  });

  it('sells added catalogs too, each product once, until they are removed', async () => {
    const data = createMockData();
    const ids = async () => (await data.shop.products(tenant, 'store-b1')).map((p) => p.id);
    await data.stores.update(tenant, 'store-b1', { extraCatalogIds: ['col-drinks', 'col-drinks', 'col-grocery'] }, 'user-b');
    expect((await data.stores.get(tenant, 'store-b1')).extraCollectionIds).toEqual(['col-drinks']);
    expect(await ids()).toEqual(['gr-1', 'gr-2', 'gr-3', 'gr-4', 'gr-5', 'dr-1', 'dr-2', 'dr-3', 'dr-4', 'dr-5']);
    const order = await data.shop.placeOrder(tenant, 'store-b1', { name: 'Ann', phone: '+380501234567', lines: [{ productId: 'dr-1', quantity: 1 }] });
    expect(order.lines[0]!.productId).toBe('dr-1');
    await data.stores.update(tenant, 'store-b1', { extraCatalogIds: [] }, 'user-b');
    expect(await ids()).toHaveLength(5);
  });

  it('refuses added catalogs for an unknown id or a site without a shop', async () => {
    const data = createMockData();
    await expect(data.stores.update(tenant, 'store-b1', { extraCatalogIds: ['nope'] }, 'user-b')).rejects.toBeInstanceOf(ValidationError);
    await expect(data.stores.update(tenant, 'site-b4', { extraCatalogIds: ['col-drinks'] }, 'user-b')).rejects.toBeInstanceOf(ValidationError);
  });

  it('remembers a shop that was turned off until it is turned on again', async () => {
    const data = createMockData();
    const flag = async () => (await data.stores.get(tenant, 'site-b4')).shopDisabled;
    await data.stores.update(tenant, 'site-b4', { catalogId: '' }, 'user-b');
    expect(await flag()).toBeUndefined();
    await data.stores.update(tenant, 'site-b4', { catalogId: 'col-grocery' }, 'user-b');
    await data.stores.update(tenant, 'site-b4', { catalogId: '' }, 'user-b');
    expect(await flag()).toBe(true);
    await data.stores.update(tenant, 'site-b4', { catalogId: 'col-grocery' }, 'user-b');
    expect(await flag()).toBeUndefined();
  });

  it('does not bring back a removed page or add a second grid when the shop is turned on again', async () => {
    const data = createMockData();
    await data.stores.update(tenant, 'site-b4', { catalogId: 'col-drinks' }, 'user-b');
    await data.pages.remove(tenant, 'site-b4', 'delivery', 'uk', 'user-b');
    await data.stores.update(tenant, 'site-b4', { catalogId: '' }, 'user-b');
    await data.stores.update(tenant, 'site-b4', { catalogId: 'col-grocery' }, 'user-b');
    expect((await data.pages.list(tenant, 'site-b4')).find((p) => p.slug === 'delivery')?.status).toBe('removed');
    expect((await types(data, 'site-b4', 'home')).filter((t) => t === 'ProductGrid')).toHaveLength(1);
  });

  it('brings an untouched template of an old state file up to the current page set', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'tpl-')), 'state.json');
    const old = seedState();
    const home = old.pages['tpl-business\u0000home\u0000uk']!;
    old.pages['tpl-business\u0000services\u0000uk'] = home.map((r) => ({ ...r, id: 'old-services', slug: 'services' }));
    delete old.pages['tpl-business\u0000about\u0000uk'];
    writeFileSync(statePath, JSON.stringify(old));
    const data = createMockData({ statePath });
    const pages = await data.pages.list('platform', 'tpl-business');
    expect(pages.map((p) => p.slug).sort()).toEqual(['about', 'contact', 'home']);
  });
});
