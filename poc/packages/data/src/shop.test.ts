import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { productListMaxWidth } from '@msf/block-schema';
import { ForbiddenError, NotFoundError, ValidationError, createMockData, seedState } from './index';

const tenant = 'tenant-b';
const demoSite = 'store-b1';

const byId = <T extends { id: string }>(list: T[], id: string): T => {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};

describe('shop catalogs', () => {
  it('create imports the starting catalog once, or starts empty, and refuses an unknown one', async () => {
    const data = createMockData();
    const template = 'tpl-fashion';
    expect((await data.catalog.list()).map((c) => c.id)).toEqual(['col-drinks', 'col-souvenirs', 'col-bakery', 'col-merch', 'col-grocery']);

    const coffee = await data.stores.create(tenant, { name: 'Coffee shop', subdomain: 'coffee-x', templateId: template, catalogId: 'col-drinks' });
    expect(coffee.shopEnabled).toBe(true);
    expect((await data.shop.products(tenant, coffee.id)).map((p) => p.id)).toEqual(['dr-1', 'dr-2', 'dr-3', 'dr-4', 'dr-5']);

    const empty = await data.stores.create(tenant, { name: 'Empty shop', subdomain: 'none-x', templateId: template });
    expect(empty.shopEnabled).toBe(true);
    expect(await data.shop.products(tenant, empty.id)).toEqual([]);

    await expect(
      data.stores.create(tenant, { name: 'X', subdomain: 'bad-x', templateId: template, catalogId: 'nope' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('create and the shop switch import several catalogs at once', async () => {
    const data = createMockData();
    const both = await data.stores.create(tenant, { name: 'Two', subdomain: 'two-x', templateId: 'tpl-fashion', catalogIds: ['col-drinks', 'col-bakery'] });
    const ids = (await data.shop.products(tenant, both.id)).map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['dr-1']));
    expect(new Set(ids.map((id) => id.split('-')[0])).size).toBe(2);

    await expect(
      data.stores.create(tenant, { name: 'X', subdomain: 'bad-y', templateId: 'tpl-fashion', catalogIds: ['col-drinks', 'nope'] }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('loads a state file without shop fields', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'poc-shop-')), 'state.json');
    const seeded = seedState();
    const legacy = {
      ...seeded,
      products: seeded.products.map((x) => ({ id: x.id, collectionId: x.collectionId, name: x.name, price: x.price, imageUrl: x.imageUrl })),
      catalogs: undefined,
      storeProducts: undefined,
      retiredProducts: undefined,
      stores: Object.fromEntries(
        Object.values(seeded.stores).map(({ shopEnabled, ...x }) => [x.id, { ...x, collectionId: x.id === demoSite ? 'col-grocery' : '' }]),
      ),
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

const input = (subdomain: string, templateId: string, extra: { catalogId?: string; shopEnabled?: boolean; tier?: 'dedicated' } = {}) => ({
  name: subdomain,
  subdomain,
  templateId,
  ...extra,
});

describe('shop mode', () => {
  it('is on by default only for templates that support a shop', async () => {
    const data = createMockData();
    const shop = await data.stores.create(tenant, input('with-shop', 'tpl-fashion'), 'user-b');
    expect(shop).toMatchObject({ shopEnabled: true, serveType: 'dynamic' });
    for (const [subdomain, templateId] of [['plain-blog', 'tpl-blog'], ['plain-empty', 'tpl-empty']] as const) {
      const plain = await data.stores.create(tenant, input(subdomain, templateId), 'user-b');
      expect(plain).toMatchObject({ shopEnabled: false, serveType: 'static', tier: 'shared' });
    }
  });

  it('can be switched either way for any template', async () => {
    const data = createMockData();
    const on = await data.stores.create(tenant, input('blog-shop', 'tpl-empty', { shopEnabled: true, catalogId: 'col-grocery', tier: 'dedicated' }), 'user-b');
    expect(on).toMatchObject({ shopEnabled: true, serveType: 'dynamic', tier: 'dedicated' });
    const off = await data.stores.create(tenant, input('no-shop', 'tpl-fashion', { shopEnabled: false }), 'user-b');
    expect(off).toMatchObject({ shopEnabled: false, serveType: 'static', tier: 'shared' });
    await expect(data.stores.create(tenant, input('bad-tier', 'tpl-fashion', { shopEnabled: false, tier: 'dedicated' }))).rejects.toBeInstanceOf(ValidationError);
    await expect(data.stores.create(tenant, input('bad-cat', 'tpl-fashion', { shopEnabled: false, catalogId: 'col-drinks' }))).rejects.toBeInstanceOf(ValidationError);
  });

  it('turning it on makes the site dynamic and imports a catalog; off keeps products and pages', async () => {
    const data = createMockData();
    const on = await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-grocery' }, 'user-b');
    expect(on).toMatchObject({ shopEnabled: true, serveType: 'dynamic' });
    expect(await data.shop.products(tenant, 'site-b4')).toHaveLength(5);
    const pages = (await data.pages.list(tenant, 'site-b4')).map((p) => p.slug);
    const off = await data.stores.update(tenant, 'site-b4', { shopEnabled: false }, 'user-b');
    expect(off).toMatchObject({ shopEnabled: false, serveType: 'dynamic', shopDisabled: true });
    expect(await data.shop.products(tenant, 'site-b4')).toEqual([]);
    expect((await data.pages.list(tenant, 'site-b4')).map((p) => p.slug)).toEqual(pages);
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true }, 'user-b');
    expect(await data.shop.products(tenant, 'site-b4')).toHaveLength(5);
    expect((await data.stores.get(tenant, 'site-b4')).shopDisabled).toBeUndefined();
  });

  it('refuses a catalog without turning the shop on', async () => {
    const data = createMockData();
    for (const patch of [{ catalogId: 'col-drinks' }, { shopEnabled: false, catalogId: 'col-drinks' }, { shopEnabled: true, catalogId: 'nope' }]) {
      await expect(data.stores.update(tenant, 'site-b4', patch)).rejects.toBeInstanceOf(ValidationError);
    }
  });

  it('adds the templates without a shop to a state file written before shop support', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-data-')), 'state.json');
    const old = seedState();
    for (const id of ['tpl-blog', 'tpl-event']) {
      delete old.stores[id];
      delete old.versions[id];
    }
    for (const store of Object.values(old.stores) as unknown as Record<string, unknown>[]) {
      store.collectionId = store.shopEnabled ? 'col-merch' : '';
      delete store.shopEnabled;
      delete store.supportsShop;
    }
    writeFileSync(statePath, JSON.stringify(old));
    const data = createMockData({ statePath });
    const templates = await data.stores.listTemplates();
    expect(templates.filter((t) => t.supportsShop).map((t) => t.id).sort()).toEqual(['tpl-fashion', 'tpl-grocery']);
    expect(templates.map((t) => t.id)).toContain('tpl-event');
    expect((await data.pages.list('platform', 'tpl-event')).map((p) => p.slug).sort()).toEqual(['contact', 'home']);
  });
});

describe('shop pages', () => {
  const added = ['404', 'cart', 'checkout', 'contact', 'delivery', 'home', 'order', 'privacy', 'product', 'products', 'returns', 'terms'];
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
    expect((await data.pages.getDraft('platform', 'tpl-fashion', 'home', 'uk')).data.content.map((c) => c.type)).toContain('ProductList');
  });

  it('a new site with the shop on gets the shop pages whatever the template', async () => {
    const data = createMockData();
    const shop = await data.stores.create(tenant, input('empty-shop', 'tpl-empty', { shopEnabled: true, catalogId: 'col-drinks' }), 'user-b');
    expect(await slugs(data, shop.id)).toEqual(added);
    expect(await types(data, shop.id, 'home')).toEqual(['Stack', 'ProductList', 'Stack']);
  });

  it('turning the shop on adds a product list that is centred, at most 1216px wide, four columns', async () => {
    const data = createMockData();
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-drinks' }, 'user-b');
    const home = await data.pages.getDraft(tenant, 'site-b4', 'home', 'uk');
    const list = home.data.content.find((c) => c.type === 'ProductList');
    expect(list?.props).toMatchObject({ columns: 4, pageSize: 6, loadMore: true, maxWidth: '1216px', margin: '0 auto', padding: '48px 24px' });
  });

  it('a seeded shop template starts its home list the same way', async () => {
    const data = createMockData();
    const home = await data.pages.getDraft('platform', 'tpl-fashion', 'home', 'uk');
    expect(home.data.content.find((c) => c.type === 'ProductList')?.props).toMatchObject({ columns: 4, maxWidth: '1216px', margin: '0 auto' });
  });

  it('a shop created from a shop template has a centred, padded home list capped by the card width', async () => {
    const data = createMockData();
    const shop = await data.stores.create(tenant, input('from-fashion', 'tpl-fashion', { shopEnabled: true, catalogId: 'col-drinks' }), 'user-b');
    const home = await data.pages.getDraft(tenant, shop.id, 'home', 'uk');
    const lists = home.data.content.filter((c) => c.type === 'ProductList');
    expect(lists).toHaveLength(1);
    expect(lists[0]?.props).toMatchObject({ margin: '0 auto', padding: '48px 24px', maxWidth: productListMaxWidth(4), columns: 4 });
  });

  it('turning the shop on adds the missing pages and publishes them on a published site', async () => {
    const data = createMockData();
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-drinks' }, 'user-b');
    expect(await slugs(data, 'site-b4')).toEqual([...added.filter((slug) => slug !== '404'), 'services'].sort());
    expect(await types(data, 'site-b4', 'home')).toEqual(['Stack', 'HeroSection', 'TextSection', 'ProductList', 'Stack']);
    expect(await types(data, 'site-b4', 'delivery')).toEqual(['Stack', 'TextSection', 'Stack']);
    expect(await data.pages.getPublished('site-b4', 'delivery', 'uk')).not.toBeNull();
    const live = await data.pages.getPublished('site-b4', 'home', 'uk');
    expect(live!.data.content.map((c) => c.type)).toContain('ProductList');
  });

  it('leaves unpublished home page edits unpublished', async () => {
    const data = createMockData();
    const home = await draft(data, 'site-b4', 'home');
    await data.pages.saveDraft(tenant, 'site-b4', 'home', 'uk', { ...home.data, root: { props: { title: 'Work in progress' } } }, 'editor', 'user-b');
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-drinks' }, 'user-b');
    expect(await types(data, 'site-b4', 'home')).toContain('ProductList');
    const live = await data.pages.getPublished('site-b4', 'home', 'uk');
    expect(live!.data.root.props.title).not.toBe('Work in progress');
    expect(live!.data.content.map((c) => c.type)).not.toContain('ProductList');
  });

  it('moves an old state file off the demo catalogs onto the mock ones', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'demo-')), 'state.json');
    const old = seedState();
    old.catalogs = [{ id: 'col-demo', name: 'Demo catalog' }];
    old.products = [{ id: 'p-1', collectionId: 'col-demo', sku: 'DEMO-1', name: 'Old', description: '', price: 1, imageUrl: '' }];
    delete (old.stores['store-a'] as { shopEnabled?: boolean }).shopEnabled;
    Object.assign(old.stores['store-a']!, { collectionId: 'col-demo' });
    delete old.storeProducts['store-a'];
    writeFileSync(statePath, JSON.stringify(old));
    const data = createMockData({ statePath });
    expect((await data.catalog.list()).map((c) => c.id)).toEqual(['col-drinks', 'col-souvenirs', 'col-bakery', 'col-merch', 'col-grocery']);
    expect(await data.catalog.products('col-demo')).toEqual([]);
    expect((await data.shop.products('tenant-a', 'store-a')).map((p) => p.id)).toEqual(['mr-1', 'mr-2', 'mr-3', 'mr-4', 'mr-5']);
  });

  it('remembers a shop that was turned off until it is turned on again', async () => {
    const data = createMockData();
    const flag = async () => (await data.stores.get(tenant, 'site-b4')).shopDisabled;
    await data.stores.update(tenant, 'site-b4', { shopEnabled: false }, 'user-b');
    expect(await flag()).toBeUndefined();
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-grocery' }, 'user-b');
    await data.stores.update(tenant, 'site-b4', { shopEnabled: false }, 'user-b');
    expect(await flag()).toBe(true);
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-grocery' }, 'user-b');
    expect(await flag()).toBeUndefined();
  });

  it('does not bring back a removed page or add a second grid when the shop is turned on again', async () => {
    const data = createMockData();
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-drinks' }, 'user-b');
    await data.pages.remove(tenant, 'site-b4', 'delivery', 'uk', 'user-b');
    await data.stores.update(tenant, 'site-b4', { shopEnabled: false }, 'user-b');
    await data.stores.update(tenant, 'site-b4', { shopEnabled: true, catalogId: 'col-grocery' }, 'user-b');
    expect((await data.pages.list(tenant, 'site-b4')).find((p) => p.slug === 'delivery')?.status).toBe('removed');
    expect((await types(data, 'site-b4', 'home')).filter((t) => t === 'ProductList')).toHaveLength(1);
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
