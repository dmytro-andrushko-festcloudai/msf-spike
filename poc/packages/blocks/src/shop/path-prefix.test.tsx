import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Breadcrumbs } from '../primitives/breadcrumbs';
import { ProductCard } from '../product-list/product-card';
import { CartLink } from './cart-link';

const product = { id: 'p-1', name: 'Mug', price: 5 };
const hrefs = (markup: string) => [...markup.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

describe('the path prefix of a language', () => {
  it('goes before the cart link and the product link, and is nothing without one', () => {
    expect(hrefs(renderToStaticMarkup(<CartLink locale="en" pathPrefix="/en" />))).toEqual(['/en/cart']);
    expect(hrefs(renderToStaticMarkup(<CartLink locale="uk" />))).toEqual(['/cart']);
    expect(hrefs(renderToStaticMarkup(<ProductCard product={product} shop pathPrefix="/en" />))).toEqual(['/en/products/p-1']);
    expect(hrefs(renderToStaticMarkup(<ProductCard product={product} shop />))).toEqual(['/products/p-1']);
  });

  it('keeps the product id encoded in the link', () => {
    expect(hrefs(renderToStaticMarkup(<ProductCard product={{ ...product, id: 'a/b?c' }} shop pathPrefix="/pl" />))).toEqual(['/pl/products/a%2Fb%3Fc']);
  });

  it('leads the home step of a product trail to the home page of the language', () => {
    const trail = { id: 'p-1', name: 'Mug', price: 5, currency: 'UAH', images: [] } as never;
    expect(hrefs(renderToStaticMarkup(<Breadcrumbs id="b" source="product.trail" product={trail} pathPrefix="/en" />))).toEqual(['/en']);
    expect(hrefs(renderToStaticMarkup(<Breadcrumbs id="b" source="product.trail" product={trail} />))).toEqual(['/']);
  });
});
