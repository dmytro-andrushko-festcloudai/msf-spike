// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProductContextProvider, type ProductContext } from '../product/context';
import { readCart } from '../shop/cart';
import { Button } from './button';
import { Image } from './image';
import { Text } from './text';

const product: ProductContext = {
  id: 'p1',
  name: 'Mug',
  price: 100,
  currency: 'UAH',
  description: 'A mug',
  sku: 'MUG-1',
  stock: 3,
  images: ['/a.png', '/b.png'],
};

const withProduct = (node: React.ReactNode, p: ProductContext = product) =>
  renderToStaticMarkup(<ProductContextProvider product={p}>{node}</ProductContextProvider>);

describe('bound Text', () => {
  it('shows the formatted price', () => {
    const html = withProduct(<Text id="t" text="x" source="product.price" />);
    expect(html).toContain('100');
    expect(html).toContain('₴');
    expect(html).not.toContain('>x<');
  });

  it('shows the name, description, sku and stock status', () => {
    expect(withProduct(<Text id="t" text="x" source="product.name" />)).toContain('Mug');
    expect(withProduct(<Text id="t" text="x" source="product.description" />)).toContain('A mug');
    expect(withProduct(<Text id="t" text="x" source="product.sku" />)).toContain('MUG-1');
    expect(withProduct(<Text id="t" text="x" source="product.stockStatus" />)).toContain('In stock');
    expect(withProduct(<Text id="t" text="x" source="product.stockStatus" />, { ...product, stock: 0 })).toContain('Out of stock');
  });

  it('strikes the compare-at price only when it is above the price', () => {
    const node = <Text id="t" text="x" source="product.compareAtPrice" />;
    expect(withProduct(node, { ...product, compareAtPrice: 150 })).toMatch(/<s[ >]/);
    expect(withProduct(node, { ...product, compareAtPrice: 100 })).toBe('');
    expect(withProduct(node)).toBe('');
  });

  it('renders nothing without a product', () => {
    expect(renderToStaticMarkup(<Text id="t" text="x" source="product.name" />)).toBe('');
  });

  it('keeps plain text unchanged', () => {
    expect(renderToStaticMarkup(<Text id="t" text="Hello" />)).toContain('Hello');
  });

  it('accepts adaptive and customCss', () => {
    const html = withProduct(<Text id="t" text="x" source="product.name" adaptive={{ mobile: { variant: 'h3' } }} customCss="color: red" />);
    expect(html).toContain('Mug');
    expect(html).toContain('color');
  });
});

describe('bound Image', () => {
  it('uses the first product image', () => {
    const html = withProduct(<Image id="i" src="/x.png" alt="" source="product.image" />);
    expect(html).toContain('src="/a.png"');
    expect(html).toContain('alt="Mug"');
  });

  it('renders nothing without a product or an image', () => {
    expect(renderToStaticMarkup(<Image id="i" src="/x.png" source="product.image" />)).toBe('');
    expect(withProduct(<Image id="i" src="/x.png" source="product.image" />, { ...product, images: [] })).toBe('');
  });
});

describe('addToCart Button', () => {
  beforeEach(() => localStorage.clear());

  it('needs no href and renders nothing without a product', () => {
    expect(renderToStaticMarkup(<Button id="b" label="Buy" type="addToCart" />)).toBe('');
    expect(withProduct(<Button id="b" label="Buy" type="addToCart" />)).toContain('<button');
  });

  it('adds the product to the cart', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <ProductContextProvider product={product}>
          <Button id="b" label="Buy" type="addToCart" />
        </ProductContextProvider>,
      );
    });
    await act(async () => host.querySelector('button')!.click());
    expect(readCart()).toEqual([expect.objectContaining({ productId: 'p1', quantity: 1 })]);
    await act(async () => root.unmount());
  });
});
