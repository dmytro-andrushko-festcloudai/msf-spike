import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Href } from '@msf/block-schema';
import { MOCK_CATALOGS, mockProducts } from './mock-catalogs';
import { PRODUCT_PICTURES, productPictureFor } from './product-pictures';
import { toShopProduct } from './shop';
import type { AdminProduct } from './types';

const DIR = path.resolve(__dirname, '../../../apps/storefront/public/stock');

describe('demo product pictures', () => {
  it('are local files of the repository, one per url, safe to link', () => {
    expect(PRODUCT_PICTURES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(PRODUCT_PICTURES).size).toBe(PRODUCT_PICTURES.length);
    for (const url of PRODUCT_PICTURES) {
      expect(url).toMatch(/^\/stock\/product-[a-z-]+\.svg$/);
      expect(Href.safeParse(url).success).toBe(true);
      const svg = readFileSync(path.join(DIR, path.basename(url)), 'utf8');
      expect(svg).toContain('viewBox="0 0 800 800"');
      expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/<script|<foreignObject|href=|on[a-z]+=|https?:/i);
    }
  });

  it('are assigned by the product id, the same on every call and spread over the list', () => {
    expect(productPictureFor('platform:42')).toBe(productPictureFor('platform:42'));
    expect(PRODUCT_PICTURES).toContain(productPictureFor('anything'));
    const used = new Set(Array.from({ length: 200 }, (_, i) => productPictureFor(`p-${i}`)));
    expect(used.size).toBe(PRODUCT_PICTURES.length);
  });

  it('are on every product of the demo catalogs, with no outside address', () => {
    for (const catalog of MOCK_CATALOGS) {
      for (const p of mockProducts(catalog.id)) {
        expect(PRODUCT_PICTURES, p.id).toContain(p.imageUrl);
        for (const url of p.images ?? []) expect(PRODUCT_PICTURES, p.id).toContain(url);
      }
    }
  });

  it('stand in for a product that has none when the shop reads it, without touching the stored one', () => {
    const base = { id: 'x1', sku: 's', name: 'N', description: '', imageUrl: '', price: { amount: 5, currency: 'UAH' }, catalogId: '', custom: {} } as AdminProduct;
    expect(toShopProduct(base).imageUrl).toBe(productPictureFor('x1'));
    expect(toShopProduct({ ...base, imageUrl: '/media/t/w/a.png' }).imageUrl).toBe('/media/t/w/a.png');
    expect(base.imageUrl).toBe('');
  });
});
