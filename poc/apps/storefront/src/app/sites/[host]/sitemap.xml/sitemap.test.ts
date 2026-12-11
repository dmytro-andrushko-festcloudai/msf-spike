import { beforeEach, describe, expect, it } from 'vitest';
import { getData } from '../../../../lib/data';
import { GET } from './route';

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
});

async function paths(host: string): Promise<string[]> {
  const res = await GET(new Request(`http://${host}/sitemap.xml`), { params: Promise.resolve({ host }) });
  return [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(String(m[1])).pathname);
}

describe('sitemap product pages', () => {
  it('lists the visible products of a site with a catalog', async () => {
    const list = await paths('store-a.localhost');
    expect(list).toContain('/');
    expect(list).toContain('/products/mr-1');
  });

  it('leaves out a product hidden on this site', async () => {
    await getData().shop.updateProduct('tenant-a', 'store-a', 'mr-1', { hidden: true });
    const list = await paths('store-a.localhost');
    expect(list).not.toContain('/products/mr-1');
    expect(list).toContain('/products/mr-2');
  });

  it('drops every product page when the shop is turned off, keeping the pages', async () => {
    await getData().stores.update('tenant-a', 'store-a', { shopEnabled: false }, 'test');
    const list = await paths('store-a.localhost');
    expect(list.some((path) => path.startsWith('/products/'))).toBe(false);
    expect(list).toContain('/');
  });

  it('a site without a shop has no product pages', async () => {
    const list = await paths('site-b4.localhost');
    expect(list).toContain('/');
    expect(list.some((path) => path.startsWith('/products/'))).toBe(false);
  });
});
