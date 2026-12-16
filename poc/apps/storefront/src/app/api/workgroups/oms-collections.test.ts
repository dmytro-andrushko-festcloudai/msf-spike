import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { signToken } from '../../../lib/auth';
import { omsUrl } from '../../../lib/oms';
import { forgetPlatformRefresh } from '../../../lib/platform-products';
import { POST as provision } from '../provision/route';
import { PATCH as patchStore } from '../stores/[storeId]/route';
import { GET as listProducts } from '../stores/[storeId]/products/route';
import { GET as listWorkgroups } from './route';
import { GET as listCollections } from './[workgroupId]/collections/route';

const tokens = { a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }) };

async function call(
  handler: (req: Request, ctx: never) => Promise<Response>,
  who: 'a' | null,
  opts: { params?: Record<string, string>; method?: 'GET' | 'PATCH' | 'POST'; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request('http://x/api/test', {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) } as never);
  return { status: res.status, body: await res.json() };
}

const GROUP = 'wg-1';
const OTHER_GROUP = 'wg-2';
const COLLECTION = 'col-1';
const nomenclature = (name: string, sku: string, price: number | null) => ({
  fcp_id: `n-${sku}`,
  name,
  sku,
  prices: price === null ? [] : [{ price_value_decimal: price, effective_date: '2026-01-01' }],
});

function fakeOms(down = false, prices: Record<string, number> = {}) {
  const asked: { query: string; variables: Record<string, string> }[] = [];
  const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
    if (down) throw new Error('connection refused');
    const { query, variables } = JSON.parse(String(init?.body));
    asked.push({ query, variables });
    if (query.includes('oms_workgroup_v1_workgroups')) {
      return Response.json({ data: { workgroups: [{ fcp_id: GROUP, name: 'Coffee' }, { fcp_id: OTHER_GROUP, name: 'Other' }] } });
    }
    if (query.includes('productcatalogueitem_product_catalogue_fcp_id_array_aggregate')) {
      return Response.json({
        data: { collections: variables.workgroup === GROUP ? [{ fcp_id: COLLECTION, name: 'Beans', items: { aggregate: { count: 3 } } }] : [] },
      });
    }
    const belongs = variables.workgroup === GROUP && variables.collection === COLLECTION;
    return Response.json({
      data: {
        collections: belongs
          ? [{ items: [{ product: null }, { product: { nomenclatures: [nomenclature('Ethiopia 250 g', 'CK-001', prices['CK-001'] ?? 280), nomenclature('No price', 'CK-002', null)] } }, { product: { nomenclatures: [nomenclature('Kenya', 'CK-003', 310)] } }] }]
          : [],
      },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { asked, fetchMock };
}

beforeEach(() => {
  forgetPlatformRefresh();
  process.env.PLATFORM_PRODUCTS_TTL_SECONDS = '0';
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('workgroups and collections from OMS', () => {
  it('needs a token', async () => {
    fakeOms();
    expect((await call(listWorkgroups, null)).status).toBe(401);
    expect((await call(listCollections, null, { params: { workgroupId: GROUP } })).status).toBe(401);
  });

  it('lists workgroups and only the collections of the chosen one', async () => {
    fakeOms();
    expect((await call(listWorkgroups, 'a')).body.workgroups).toEqual([{ id: GROUP, name: 'Coffee' }, { id: OTHER_GROUP, name: 'Other' }]);
    expect((await call(listCollections, 'a', { params: { workgroupId: GROUP } })).body.collections).toEqual([{ id: COLLECTION, name: 'Beans', productCount: 3 }]);
    expect((await call(listCollections, 'a', { params: { workgroupId: OTHER_GROUP } })).body.collections).toEqual([]);
  });

  it('sends the workgroup as a variable and refuses a malformed id', async () => {
    const { asked } = fakeOms();
    expect((await call(listCollections, 'a', { params: { workgroupId: 'x" } }) { y' } })).status).toBe(400);
    await call(listCollections, 'a', { params: { workgroupId: GROUP } });
    expect(asked).toHaveLength(1);
    expect(asked[0]!.variables).toEqual({ workgroup: GROUP });
    expect(asked[0]!.query).not.toContain(GROUP);
  });

  it('answers 502 with a plain message when OMS is down', async () => {
    fakeOms(true);
    const r = await call(listWorkgroups, 'a');
    expect(r.status).toBe(502);
    expect(r.body.error).toMatch(/unavailable/);
  });

  it('creates a site with the products of the collection, skipping nomenclatures without a price', async () => {
    fakeOms();
    const r = await call(provision, 'a', {
      body: { name: 'Beans', subdomain: 'beans-oms', templateId: 'tpl-fashion', shopEnabled: true, workgroupId: GROUP, collectionId: COLLECTION },
    });
    expect(r.status).toBe(202);
    expect(r.body.seededProducts).toEqual({ products: 2 });
    const products = await call(listProducts, 'a', { params: { storeId: r.body.storeId } });
    expect(products.body.products.map((p: { name: string; price: { amount: number } }) => [p.name, p.price.amount])).toEqual([['Ethiopia 250 g', 280], ['Kenya', 310]]);
  });

  it('refuses a collection of another workgroup before any site exists', async () => {
    fakeOms();
    const r = await call(provision, 'a', {
      body: { name: 'Swapped', subdomain: 'swapped-oms', templateId: 'tpl-fashion', shopEnabled: true, workgroupId: OTHER_GROUP, collectionId: COLLECTION },
    });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('The collection does not belong to the workgroup');
    expect((await call(provision, 'a', { body: { name: 'Swapped', subdomain: 'swapped-oms', templateId: 'tpl-fashion' } })).status).toBe(202);
  });

  it('needs both ids, the shop, and not a catalog at the same time', async () => {
    fakeOms();
    const base = { name: 'X', subdomain: 'x-oms', templateId: 'tpl-fashion' };
    expect((await call(provision, 'a', { body: { ...base, shopEnabled: true, collectionId: COLLECTION } })).status).toBe(400);
    expect((await call(provision, 'a', { body: { ...base, shopEnabled: true, workgroupId: GROUP } })).status).toBe(400);
    expect((await call(provision, 'a', { body: { ...base, workgroupId: GROUP, collectionId: COLLECTION } })).status).toBe(400);
    expect((await call(provision, 'a', { body: { ...base, shopEnabled: true, workgroupId: GROUP, collectionId: COLLECTION, catalogIds: ['col-drinks'] } })).status).toBe(400);
  });

  it('ignores a product list sent by the browser', async () => {
    fakeOms();
    const r = await call(provision, 'a', {
      body: { name: 'Beans', subdomain: 'beans-own', templateId: 'tpl-fashion', shopEnabled: true, workgroupId: GROUP, collectionId: COLLECTION, products: [{ sku: 'EVIL', title: 'Evil', price: 1 }] },
    });
    const products = await call(listProducts, 'a', { params: { storeId: r.body.storeId } });
    expect(products.body.products.map((p: { name: string }) => p.name)).not.toContain('Evil');
  });

  it('adds the collection when the shop is turned on later, and refuses it without the shop', async () => {
    fakeOms();
    const site = await call(provision, 'a', { body: { name: 'Static', subdomain: 'static-oms', templateId: 'tpl-event', shopEnabled: false } });
    const params = { storeId: site.body.storeId };
    expect((await call(patchStore, 'a', { params, method: 'PATCH', body: { workgroupId: GROUP, collectionId: COLLECTION } })).status).toBe(400);
    const on = await call(patchStore, 'a', { params, method: 'PATCH', body: { shopEnabled: true, workgroupId: GROUP, collectionId: COLLECTION } });
    expect(on.status).toBe(200);
    expect(on.body.seededProducts).toEqual({ products: 2 });
    expect((await call(patchStore, 'a', { params, method: 'PATCH', body: { shopEnabled: true, workgroupId: OTHER_GROUP, collectionId: COLLECTION } })).status).toBe(400);
  });

  it('shows a price changed on the platform the next time the shop is read, and keeps the shop when OMS is down', async () => {
    fakeOms(false, { 'CK-001': 280 });
    const site = await call(provision, 'a', {
      body: { name: 'Beans', subdomain: 'beans-live', templateId: 'tpl-fashion', shopEnabled: true, workgroupId: GROUP, collectionId: COLLECTION },
    });
    const params = { storeId: site.body.storeId };
    const priceOf = async () => (await call(listProducts, 'a', { params })).body.products.find((p: { name: string }) => p.name === 'Ethiopia 250 g')?.price.amount;
    expect(await priceOf()).toBe(280);
    fakeOms(false, { 'CK-001': 350 });
    expect(await priceOf()).toBe(350);
    fakeOms(true);
    expect(await priceOf()).toBe(350);
  });

  it('does not read the platform again within the lifetime', async () => {
    process.env.PLATFORM_PRODUCTS_TTL_SECONDS = '60';
    const { fetchMock } = fakeOms();
    const site = await call(provision, 'a', {
      body: { name: 'Beans', subdomain: 'beans-ttl', templateId: 'tpl-fashion', shopEnabled: true, workgroupId: GROUP, collectionId: COLLECTION },
    });
    const params = { storeId: site.body.storeId };
    const reads = fetchMock.mock.calls.length;
    await call(listProducts, 'a', { params });
    await call(listProducts, 'a', { params });
    expect(fetchMock.mock.calls.length).toBe(reads);
  });

  it('talks to OMS over https, or to this machine', () => {
    expect(omsUrl('http://127.0.0.1:3210/v1/graphql').hostname).toBe('127.0.0.1');
    expect(omsUrl('https://oms.example/v1/graphql').protocol).toBe('https:');
    expect(() => omsUrl('http://oms.example/v1/graphql')).toThrow();
    expect(() => omsUrl('http://10.0.0.5/v1/graphql')).toThrow();
  });
});
