import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ICON_NAMES } from '@msf/block-schema';
import { Badge } from './badge';
import { Divider } from './divider';
import { Icon } from './icon';
import { TextLink } from './link';
import type { ProductContext } from '../product/context';

const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<link[^>]*>/g, '');
const product = (over: Partial<ProductContext> = {}): ProductContext => ({
  id: 'p1',
  name: 'Mug',
  price: 80,
  currency: 'UAH',
  description: '',
  sku: 'M1',
  images: [],
  ...over,
});

describe('Divider', () => {
  it('is an hr for a horizontal line', () => {
    expect(noStyle(renderToStaticMarkup(<Divider id="d" />))).toMatch(/^<hr id="d" class="[^"]*"\/>$/);
  });
  it('is a separator for a vertical line', () => {
    const html = noStyle(renderToStaticMarkup(<Divider id="d" orientation="vertical" />));
    expect(html).toMatch(/^<div id="d" role="separator" aria-orientation="vertical" class="[^"]*"><\/div>$/);
  });
  it('writes the thickness and colour as atoms and nothing as an inline style', () => {
    const html = renderToStaticMarkup(<Divider id="d" thickness="4px" lineColor="#ff0000" />);
    expect(html).toContain('--msf-thickness:4px');
    expect(html).toContain('color:#ff0000');
    expect(noStyle(html)).not.toContain('style=');
  });
  it('drops a thickness that is not a plain size', () => {
    expect(renderToStaticMarkup(<Divider id="d" thickness="1e9px" />)).not.toContain('1e9px');
  });
});

describe('Badge', () => {
  it('shows its text escaped', () => {
    const html = noStyle(renderToStaticMarkup(<Badge id="b" text="<b>New</b>" />));
    expect(html).toContain('&lt;b&gt;New&lt;/b&gt;');
    expect(html).toMatch(/^<span id="b" class="[^"]*">/);
  });
  it('puts a dot in front of the text, hidden from screen readers', () => {
    expect(noStyle(renderToStaticMarkup(<Badge id="b" text="Sale" dot />))).toMatch(/<span aria-hidden="true" class="[^"]*"><\/span>Sale/);
  });
  it('shows the discount of the product and nothing without a sale', () => {
    const sale = product({ price: 80, compareAtPrice: 100 });
    expect(noStyle(renderToStaticMarkup(<Badge id="b" text="x" source="product.discount" product={sale} />))).toContain('-20%');
    expect(renderToStaticMarkup(<Badge id="b" text="x" source="product.discount" product={product()} />)).toBe('');
    expect(renderToStaticMarkup(<Badge id="b" text="x" source="product.discount" product={product({ price: 100, compareAtPrice: 100 })} />)).toBe('');
  });
  it('shows the stock status in the page language', () => {
    expect(noStyle(renderToStaticMarkup(<Badge id="b" text="x" source="product.stockStatus" product={product({ stock: 0 })} />))).toContain('Out of stock');
    expect(noStyle(renderToStaticMarkup(<Badge id="b" text="x" source="product.stockStatus" product={product()} />))).toContain('In stock');
  });
  it('renders nothing for a product source without a product', () => {
    expect(renderToStaticMarkup(<Badge id="b" text="x" source="product.discount" />)).toBe('');
  });
});

describe('Link', () => {
  it('is an anchor with the href and a new tab only with its flag', () => {
    expect(noStyle(renderToStaticMarkup(<TextLink id="l" text="More" href="/about" />))).toMatch(/^<a id="l" href="\/about" class="[^"]*">More<\/a>$/);
    expect(renderToStaticMarkup(<TextLink id="l" text="More" href="/about" newTab />)).toContain('rel="noopener noreferrer"');
  });
  it('is a span when the href is not safe or when there is none', () => {
    expect(noStyle(renderToStaticMarkup(<TextLink id="l" text="More" href="javascript:alert(1)" />))).toMatch(/^<span id="l"/);
    expect(noStyle(renderToStaticMarkup(<TextLink id="l" text="More" />))).toMatch(/^<span id="l"/);
  });
  it('is a button for a control on another block', () => {
    const html = renderToStaticMarkup(<TextLink id="l" text="Open" action="invoke" target="popup" method="show" />);
    expect(html).toMatch(/<button[^>]*data-msf-action="invoke"[^>]*data-msf-target="popup"/);
  });
  it('escapes its text', () => {
    expect(renderToStaticMarkup(<TextLink id="l" text="<i>x</i>" href="/a" />)).toContain('&lt;i&gt;x&lt;/i&gt;');
  });
});

describe('Icon', () => {
  const ALLOWED_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon']);
  const ALLOWED_ATTRS = new Set(['id', 'class', 'viewBox', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'd', 'cx', 'cy', 'r', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'rx', 'points', 'aria-hidden', 'aria-label', 'role', 'focusable', 'xmlns']);

  it.each(ICON_NAMES)('draws %s from the closed list of SVG tags and attributes only', (icon) => {
    const html = noStyle(renderToStaticMarkup(<Icon id="i" icon={icon} />));
    expect(html).not.toMatch(/<script|on\w+=|href=|style=/i);
    for (const [, tag] of html.matchAll(/<([a-z0-9]+)[\s/>]/g)) expect(ALLOWED_TAGS.has(tag!), `${icon}: <${tag}>`).toBe(true);
    for (const [, name] of html.matchAll(/\s([a-zA-Z:-]+)="/g)) expect(ALLOWED_ATTRS.has(name!), `${icon}: ${name}`).toBe(true);
  });
  it('takes the colour of the text unless it has its own', () => {
    expect(noStyle(renderToStaticMarkup(<Icon id="i" icon="cart" />))).toContain('stroke="currentColor"');
    expect(renderToStaticMarkup(<Icon id="i" icon="cart" iconColor="#ff0000" />)).toContain('color:#ff0000');
  });
  it('is hidden from screen readers without a label and an image with one', () => {
    expect(noStyle(renderToStaticMarkup(<Icon id="i" icon="cart" />))).toContain('aria-hidden="true"');
    const labelled = noStyle(renderToStaticMarkup(<Icon id="i" icon="cart" ariaLabel="Cart" />));
    expect(labelled).toContain('role="img"');
    expect(labelled).toContain('aria-label="Cart"');
    expect(labelled).not.toContain('aria-hidden');
  });
  it('is clickable through a wrapper that carries the label', () => {
    const html = noStyle(renderToStaticMarkup(<Icon id="i" icon="cart" ariaLabel="Cart" href="/cart" />));
    expect(html).toMatch(/^<a [^>]*href="\/cart"[^>]*aria-label="Cart"[^>]*><svg id="i"[^>]*aria-hidden="true"/);
  });
  it('shows nothing for an icon name outside the list', () => {
    expect(renderToStaticMarkup(<Icon id="i" icon={'skull' as never} />)).toBe('');
  });
});
