import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProductContext } from '../product/context';
import { Button } from './button';
import { Image } from './image';
import { Input } from './input';
import { Stack } from './stack';
import { Text } from './text';

const product: ProductContext = {
  id: 'p1',
  name: 'Mug "XL"',
  price: 100,
  currency: 'UAH',
  description: 'A mug',
  sku: 'MUG-1',
  stock: 3,
  images: ['/a.png'],
};

// React hoists an image preload link in front of the markup.
const html = (node: ReactElement) => renderToStaticMarkup(node).replace(/<link rel="preload"[^>]*>/g, '');

describe('Button', () => {
  it('without a link or an action is a plain button', () => {
    expect(html(<Button id="b" label="Go" />)).toMatch(/^<button[^>]*type="button"[^>]*>Go<\/button>$/);
  });

  it('with a link is an anchor', () => {
    expect(html(<Button id="b" label="Go" href="/catalog" />)).toMatch(/^<a [^>]*href="\/catalog"[^>]*>Go<\/a>$/);
  });

  it('opens a link in a new tab safely', () => {
    const out = html(<Button id="b" label="Go" href="https://example.com" newTab />);
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(html(<Button id="b" label="Go" href="/a" />)).not.toContain('target=');
  });

  it('scrolls to a block with an anchor link', () => {
    expect(html(<Button id="b" label="Go" href="#hero" />)).toMatch(/<a [^>]*href="#hero"/);
  });

  it('does not make an anchor of a link that is not safe', () => {
    const out = html(<Button id="b" label="Go" href="javascript:alert(1)" />);
    expect(out).toMatch(/^<span/);
    expect(out).not.toContain('javascript');
  });

  it('adds to the cart with the product written into data attributes', () => {
    const out = html(<Button id="b" label="Buy" action="addToCart" product={product} />);
    expect(out).toContain('data-msf-action="addToCart"');
    expect(out).toContain('data-msf-product="p1"');
    expect(out).toContain('data-msf-name="Mug &quot;XL&quot;"');
    expect(out).toContain('data-msf-price="100"');
    expect(out).toMatch(/^<button[^>]*type="button"/);
  });

  it('carries the first picture and the old price for the cart page, only for add to cart', () => {
    const withMore = { ...product, images: ['/media/p1.png'], compareAtPrice: 120 };
    const out = html(<Button id="b" label="Buy" action="addToCart" product={withMore} />);
    expect(out).toContain('data-msf-image="/media/p1.png"');
    expect(out).toContain('data-msf-compareat="120"');
    expect(html(<Button id="b" label="Buy" action="addToCart" product={{ ...product, images: [] }} />)).not.toContain('data-msf-image');
    expect(html(<Button id="b" label="Save" action="toggleWishlist" product={withMore} />)).not.toContain('data-msf-image');
  });

  it('names the quantity field in a data attribute, and only for add to cart', () => {
    expect(html(<Button id="b" label="Buy" action="addToCart" quantityFrom="qty" product={product} />)).toContain('data-msf-quantityfrom="qty"');
    expect(html(<Button id="b" label="Buy" action="addToCart" product={product} />)).not.toContain('quantityfrom');
    expect(html(<Button id="b" label="Save" action="toggleWishlist" quantityFrom="qty" product={product} />)).not.toContain('quantityfrom');
  });

  it('renders nothing for a product action without a product', () => {
    expect(html(<Button id="b" label="Buy" action="addToCart" />)).toBe('');
    expect(html(<Button id="b" label="Save" action="toggleWishlist" />)).toBe('');
  });

  it('saves to the wishlist with the product', () => {
    const out = html(<Button id="b" label="Save" action="toggleWishlist" product={product} />);
    expect(out).toContain('data-msf-action="toggleWishlist"');
    expect(out).toContain('data-msf-product="p1"');
  });

  it('is disabled and says so when the product is sold out', () => {
    const out = html(<Button id="b" label="Buy" action="addToCart" product={{ ...product, stock: 0 }} />);
    expect(out).toContain('disabled');
    expect(out).toContain('Out of stock');
  });

  it('submits a form', () => {
    const out = html(<Button id="b" label="Send" action="submit" />);
    expect(out).toContain('type="submit"');
    expect(out).toContain('data-msf-action="submit"');
  });

  it('controls another block by name, with the argument escaped', () => {
    const out = html(<Button id="b" label="Open" action="invoke" target="popup" method="toggle" arg={'"><script>'} />);
    expect(out).toContain('data-msf-action="invoke"');
    expect(out).toContain('data-msf-target="popup"');
    expect(out).toContain('data-msf-method="toggle"');
    expect(out).toContain('data-msf-arg="&quot;&gt;&lt;script&gt;"');
    expect(out).not.toContain('<script>');
  });

  it('lets the action win over a stored link', () => {
    const out = html(<Button id="b" label="Buy" href="/a" action="addToCart" product={product} />);
    expect(out).not.toContain('href=');
    expect(out).toContain('data-msf-action="addToCart"');
  });

  it('does not write attributes that belong to another action', () => {
    const out = html(<Button id="b" label="Buy" action="addToCart" target="x" method="toggle" product={product} />);
    expect(out).not.toContain('data-msf-target');
    expect(out).not.toContain('data-msf-method');
  });

  it('describes itself to screen readers', () => {
    expect(html(<Button id="b" label="+" ariaLabel="Add one more" />)).toContain('aria-label="Add one more"');
    expect(html(<Button id="b" label="Go" />)).not.toContain('aria-label');
  });
});

describe('a clickable Image', () => {
  it('is an image inside an anchor', () => {
    const out = html(<Image id="i" src="/media/t/library/a1.png" alt="A" href="/catalog" ariaLabel="Open the catalog" />);
    expect(out).toMatch(/^<a [^>]*href="\/catalog"[^>]*aria-label="Open the catalog"[^>]*><img [^>]*alt="A"/);
  });

  it('is an image inside a button for an action', () => {
    const out = html(<Image id="i" src="/media/t/library/a1.png" alt="A" action="toggleWishlist" product={product} />);
    expect(out).toMatch(/^<button [^>]*data-msf-action="toggleWishlist"[^>]*><img /);
  });

  it('stays a bare image without a click', () => {
    expect(html(<Image id="i" src="/media/t/library/a1.png" alt="A" />)).toMatch(/^<img /);
  });

  it('renders nothing for a product action without a product', () => {
    expect(html(<Image id="i" src="/media/t/library/a1.png" alt="A" action="addToCart" />)).toBe('');
  });
});

describe('a clickable Stack', () => {
  it('is an anchor holding its children', () => {
    const out = html(
      <Stack id="s" href="/catalog" ariaLabel="Catalog">
        <span>inside</span>
      </Stack>,
    );
    expect(out).toMatch(/^<a [^>]*href="\/catalog"[^>]*aria-label="Catalog"[^>]*><span>inside<\/span><\/a>$/);
  });

  it('is a button for an action', () => {
    expect(html(<Stack id="s" action="invoke" target="popup" method="show" />)).toMatch(/^<button [^>]*data-msf-target="popup"/);
  });

  it('keeps its tag when it is not clickable', () => {
    expect(html(<Stack id="s" as="section" />)).toMatch(/^<section/);
  });

  it('puts its id and click attributes on the root that Puck builds from the "as" prop', () => {
    const slot = (props: Record<string, unknown>) => createElement((props.as as string | undefined) ?? 'div', { className: props.className as string }, 'x');
    const out = html(<Stack id="hero" href="/catalog" children={slot as never} />);
    expect(out).toMatch(/^<a [^>]*id="hero"[^>]*href="\/catalog"[^>]*>x<\/a>$/);
    expect(html(<Stack id="hero" children={slot as never} />)).toMatch(/^<div [^>]*id="hero"/);
  });

  it('leaves the slot alone in the editor, where the canvas owns the element', () => {
    let received: Record<string, unknown> = {};
    const slot = (props: Record<string, unknown>) => {
      received = props;
      return null;
    };
    html(<Stack id="hero" href="/catalog" editor children={slot as never} />);
    expect(received.as).toBe('div');
  });
});

describe('every primitive writes its id into the page', () => {
  it.each([
    ['Stack', <Stack key="1" id="n1" />],
    ['Text', <Text key="2" id="n1" text="Hi" />],
    ['Button', <Button key="3" id="n1" label="Go" />],
    ['Input', <Input key="4" id="n1" name="email" />],
    ['Image', <Image key="5" id="n1" src="/media/t/library/a1.png" alt="A" />],
    ['Button link', <Button key="6" id="n1" label="Go" href="/a" />],
    ['Image link', <Image key="7" id="n1" src="/media/t/library/a1.png" alt="A" href="/a" />],
  ])('%s', (_name, node) => {
    expect(html(node)).toContain('id="n1"');
  });
});
