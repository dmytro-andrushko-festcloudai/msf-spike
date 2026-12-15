import { cloneElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProductContext } from '../product/context';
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

const withProduct = (node: React.ReactElement<{ product?: ProductContext }>, p: ProductContext = product) => renderToStaticMarkup(cloneElement(node, { product: p }));

describe('bound Text', () => {
  it('shows the formatted price', () => {
    const html = withProduct(<Text id="t" text="x" source="product.price" locale="uk" />);
    expect(html).toContain('100');
    expect(html).toContain('₴');
    expect(html).not.toContain('>x<');
  });

  it('formats the price by the locale of the page', () => {
    expect(withProduct(<Text id="t" text="x" source="product.price" locale="en" />)).toContain('UAH');
    expect(withProduct(<Text id="t" text="x" source="product.price" locale="uk" />)).not.toContain('UAH');
  });

  it('says the stock status in the language of the page, English when it has no texts', () => {
    const sold = { ...product, stock: 0 };
    expect(withProduct(<Text id="t" text="x" source="product.stockStatus" locale="de" />, sold)).toContain('Out of stock');
    expect(withProduct(<Text id="t" text="x" source="product.stockStatus" locale="pl" />, sold)).toContain('Brak w magazynie');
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

describe('Image from the media library', () => {
  const LIB = '/media/t/websites/s/a1.png';

  it('shows a library image with only its address when the page has no size for it', () => {
    const html = renderToStaticMarkup(<Image id="i" src={LIB} alt="A" />);
    expect(html).toContain(`src="${LIB}"`);
    expect(html).not.toContain('width=');
  });

  it('gives the browser the size of the file, so the page does not jump while it loads', () => {
    const html = renderToStaticMarkup(<Image id="i" src={LIB} alt="A" mediaId="a1" media={{ width: 800, height: 600 }} />);
    expect(html).toContain('width="800"');
    expect(html).toContain('height="600"');
  });

  it('describes the image with the text the block has, else with the one of the file', () => {
    const media = { width: 8, height: 6, alt: 'From the library' };
    expect(renderToStaticMarkup(<Image id="i" src={LIB} alt="Own" media={media} />)).toContain('alt="Own"');
    expect(renderToStaticMarkup(<Image id="i" src={LIB} alt="" media={media} />)).toContain('alt="From the library"');
    expect(renderToStaticMarkup(<Image id="i" src={LIB} media={media} />)).toContain('alt="From the library"');
  });

  it('draws the image from the storefront when the editor lives on another origin', () => {
    const html = renderToStaticMarkup(<Image id="i" src={LIB} alt="A" mediaBase="https://shop.example.com" />);
    expect(html).toContain(`src="https://shop.example.com${LIB}"`);
  });

  it('does not move a product photo, which has its own address', () => {
    const external = { ...product, images: ['https://cdn.example.com/p.jpg'] };
    expect(withProduct(<Image id="i" src="" source="product.image" mediaBase="https://shop.example.com" />, external)).toContain('src="https://cdn.example.com/p.jpg"');
  });

  it.each(['https://evil.com/a.png', 'javascript:alert(1)', '//evil.com/a.png', '/media/../etc/a.png', '/uploads/a.png'])(
    'renders nothing for the address %j that is not in the library',
    (src) => {
      expect(renderToStaticMarkup(<Image id="i" src={src} alt="A" />)).toBe('');
    },
  );

  it('keeps the product photo address, which comes from the catalog and not from the page', () => {
    const external = { ...product, images: ['https://cdn.example.com/p.jpg'] };
    expect(withProduct(<Image id="i" src="" source="product.image" />, external)).toContain('src="https://cdn.example.com/p.jpg"');
  });
});

describe('addToCart Button', () => {
  it('needs no href and renders nothing without a product', () => {
    expect(renderToStaticMarkup(<Button id="b" label="Buy" action="addToCart" />)).toBe('');
    expect(withProduct(<Button id="b" label="Buy" action="addToCart" />)).toContain('<button');
  });
});
