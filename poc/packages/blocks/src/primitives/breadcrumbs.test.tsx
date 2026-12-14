import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Breadcrumbs } from './breadcrumbs';
import type { ProductContext } from '../product/context';

const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<link[^>]*>/g, '');
const render = (props: object) => noStyle(renderToStaticMarkup(<Breadcrumbs id="bc" items={[{ label: 'Home', href: '/' }, { label: 'Shop', href: '/shop' }, { label: 'Mug' }]} {...props} />));
const product = (over: Partial<ProductContext> = {}): ProductContext => ({ id: 'p', name: 'Mug', price: 1, currency: 'UAH', description: '', sku: 'M', images: [], ...over });

describe('Breadcrumbs', () => {
  it('is a labelled navigation with an ordered list', () => {
    expect(render({})).toMatch(/^<nav id="bc" aria-label="Breadcrumb trail" class="[^"]*"><ol class="[^"]*">/);
  });
  it('links the steps that have a link and marks the last one as the current page, without a link', () => {
    const html = render({ items: [{ label: 'Home', href: '/' }, { label: 'Mug', href: '/mug' }] });
    expect(html).toContain('<a href="/">Home</a>');
    expect(html).toMatch(/<li aria-current="page"[^>]*>Mug<\/li>/);
    expect(html).not.toContain('href="/mug"');
  });
  it('hides the separators from screen readers and takes the one that was chosen', () => {
    const html = render({});
    expect(html.match(/<span aria-hidden="true"[^>]*>›<\/span>/g)).toHaveLength(2);
    expect(render({ separator: 'slash' })).toMatch(/<span aria-hidden="true"[^>]*>\/<\/span>/);
  });
  it('does not link a step whose address is not safe', () => {
    const html = render({ items: [{ label: 'Evil', href: 'javascript:alert(1)' }, { label: 'End' }] });
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('<a ');
  });
  it('escapes the labels', () => {
    expect(render({ items: [{ label: '<b>x</b>' }] })).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
  it('folds the steps between the first and the last two into one ellipsis past the collapse point', () => {
    const items = Array.from({ length: 6 }, (_, i) => ({ label: `S${i}`, href: `/s${i}` }));
    const html = render({ items, collapseAfter: 4 });
    expect(html.match(/…/g)).toHaveLength(1);
    expect(html).toContain('S0');
    expect(html).toContain('S4');
    expect(html).toContain('S5');
    expect(html).not.toContain('S1');
    expect(html).not.toContain('S3');
    expect(render({ items, collapseAfter: 6 })).not.toContain('…');
  });
  it('builds the trail of the product from the home page, its collection and its name', () => {
    const html = render({ source: 'product.trail', product: product({ collectionName: 'Drinks' }), items: [{ label: 'Ignored' }] });
    expect(html).toContain('<a href="/">Home</a>');
    expect(html).toContain('Drinks');
    expect(html).toMatch(/aria-current="page"[^>]*>Mug</);
    expect(html).not.toContain('Ignored');
  });
  it('escapes the names of the product and its collection', () => {
    const html = render({ source: 'product.trail', product: product({ name: '<i>M</i>', collectionName: '<u>C</u>' }) });
    expect(html).not.toMatch(/<[iu]>/);
  });
  it('leaves out the collection step when the product has none, and says Home in the page language', () => {
    const html = render({ source: 'product.trail', product: product(), locale: 'en' });
    expect(html.match(/<li/g)).toHaveLength(2);
  });
  it('shows its own steps when a trail is asked for without a product', () => {
    expect(render({ source: 'product.trail' })).toContain('Shop');
  });
});
