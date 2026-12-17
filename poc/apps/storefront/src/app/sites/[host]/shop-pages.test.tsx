import { beforeEach, describe, expect, it, vi } from 'vitest';

const published = vi.fn();
vi.mock('../../../lib/cache', () => ({ cachedPublished: (...a: unknown[]) => published(...a) }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));

import { renderToStaticMarkup } from 'react-dom/server';
import { productPictureFor } from '@msf/data';
import { getData } from '../../../lib/data';
import ProductPage from './products/[productId]/page';
import CartPage from './cart/page';

const host = 'store-a.localhost';
const homePage = { data: { content: [], root: { props: {} } }, theme: {}, settings: {} };
const page = (params: object) => Promise.resolve(params as never);

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  published.mockReset();
  published.mockImplementation((_storeId: string, slug: string) => Promise.resolve(slug === 'home' ? homePage : null));
});

describe('product page', () => {
  it('shows a visible product with its price and an add to cart button', async () => {
    const element = await ProductPage({ params: page({ host, productId: 'mr-1' }) });
    const html = renderToStaticMarkup(element);
    const product = (await getData().shop.products('tenant-a', 'store-a')).find((p) => p.id === 'mr-1')!;
    expect(html).toContain(product.name);
    expect(html).toMatch(new RegExp(`${Math.trunc(product.price.amount)}[.,]00`));
    expect(html).toContain(product.description!.slice(0, 20));
    expect(html).toMatch(/В наявності|Немає в наявності/); // uk-input
    expect(html).toContain('Додати в кошик'); // uk-input
    expect(html).toContain('name="quantity"');
  });

  it('shows a stand-in picture of the platform for a product without an image', async () => {
    const made = await getData().shop.createProduct('tenant-a', 'store-a', { title: 'Mug', price: 5 });
    const html = renderToStaticMarkup(await ProductPage({ params: page({ host, productId: made.id }) }));
    expect(html).toContain('Mug');
    expect(html).toContain(`src="${productPictureFor(made.id)}"`);
  });

  it('answers 404 for a hidden product', async () => {
    await getData().shop.updateProduct('tenant-a', 'store-a', 'mr-1', { hidden: true });
    await expect(ProductPage({ params: page({ host, productId: 'mr-1' }) })).rejects.toThrow('notFound');
  });

  it('answers 404 for a product outside the site catalog', async () => {
    await expect(ProductPage({ params: page({ host, productId: 'dr-1' }) })).rejects.toThrow('notFound');
  });

  it('answers 404 for a site without a shop', async () => {
    await getData().stores.update('tenant-a', 'store-a', { shopEnabled: false });
    await expect(ProductPage({ params: page({ host, productId: 'mr-1' }) })).rejects.toThrow('notFound');
  });
});

describe('cart page', () => {
  it('shows an empty cart for a shop site', async () => {
    const element = await CartPage({ params: page({ host }) });
    expect(renderToStaticMarkup(element)).toContain('Ваш кошик порожній'); // uk-input
  });

  it('answers 404 for a site without a shop', async () => {
    await getData().stores.update('tenant-a', 'store-a', { shopEnabled: false });
    await expect(CartPage({ params: page({ host }) })).rejects.toThrow('notFound');
  });
});
