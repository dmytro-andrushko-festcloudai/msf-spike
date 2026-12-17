// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PortalHost } from '../popup/portal-host';
import { recordRecent } from '../shop/recent';
import { ProductList, type ProductCardData } from './product-list';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const product = (n: number, over: Partial<ProductCardData> = {}): ProductCardData => ({ id: `p${n}`, name: `Product ${n}`, price: n * 10, imageUrl: `/media/t/library/${n}.png`, ...over });
const catalog = [product(1, { name: 'Green tea' }), product(2, { name: 'Black coffee', price: 5 }), product(3, { name: 'Espresso beans' }), product(4, { name: 'Mint tea' }), product(5, { name: 'Cocoa' })];
const html = (props: Record<string, unknown> = {}, products = catalog) => renderToStaticMarkup(<ProductList id="pl" products={products} shop {...props} />);

describe('ProductList on the server', () => {
  it('draws every product as a card with a link to its page, and no controls (they need script)', () => {
    const out = html();
    expect(out.match(/data-product-card/g)).toHaveLength(5);
    expect(out).toContain('href="/products/p1"');
    expect(out).not.toMatch(/<input|<select/);
    expect(out).not.toMatch(/ hidden/);
  });

  it('does not link the cards of a site without a shop, and cannot add to the cart there', () => {
    const out = html({ shop: false });
    expect(out).not.toContain('href="/products/');
    expect(out).toMatch(/<button[^>]*disabled/);
  });

  it('marks a sale only where the old price is higher', () => {
    const out = html({}, [product(1, { compareAtPrice: 20 }), product(2, { compareAtPrice: 5 }), product(3)]);
    expect(out.match(/data-sale/g)).toHaveLength(1);
  });

  it('turns the add to cart button off for a product that is out of stock', () => {
    const out = html({}, [product(1, { stock: 0 })]);
    expect(out).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Out of stock<\/button>/);
  });

  it('draws at most 200 cards', () => {
    const many = Array.from({ length: 250 }, (_, i) => product(i + 1));
    expect(html({}, many).match(/data-product-card/g)).toHaveLength(200);
  });

  it('draws the text of an empty list, or a default one', () => {
    expect(html({ emptyText: 'Soon' }, [])).toContain('Soon');
    expect(html({}, [])).toContain('No products yet');
  });

  it('shows markup in a name as text and ignores an unsafe photo address', () => {
    const out = html({}, [product(1, { name: '<script>alert(1)</script>', imageUrl: 'javascript:alert(1)' })]);
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('javascript:');
    expect(out).not.toContain('<img');
  });

  it('draws the photo with its name as the text, a fixed size and lazy loading below the fold', () => {
    const out = html({}, [product(1), product(2), product(3), product(4), product(5)]);
    expect(out).toMatch(/<img[^>]*alt="Product 1"/);
    expect(out).toMatch(/<img[^>]*width="800"[^>]*height="800"/);
    expect(out).toContain('loading="lazy"');
  });

  it('loads the first cards at once, above the fold', () => {
    const out = html({}, [product(1), product(2), product(3), product(4), product(5), product(6)]);
    expect(out.match(/loading="eager"/g)).toHaveLength(4);
    expect(out.match(/loading="lazy"/g)).toHaveLength(2);
  });

  it('keeps the place of the photo when a product has none', () => {
    const out = html({}, [product(1, { imageUrl: '' })]);
    expect(out).not.toContain('<img');
    expect(out).toContain('data-no-photo');
  });

  it('draws the cards of recent products hidden, for the script to show the ones the visitor saw', () => {
    const out = html({ source: 'recent' });
    expect(out.match(/data-product-card/g)).toHaveLength(5);
    expect(out.match(/data-product-card="" data-product-id="[^"]*" hidden/g)).toHaveLength(5);
    expect(html({ source: 'recent', editor: true })).not.toMatch(/data-product-card="" data-product-id="[^"]*" hidden/);
  });

  it('puts the cards in a scrollable track as a carousel', () => {
    const out = html({ layout: 'carousel' });
    expect(out).toMatch(/data-carousel-track/);
  });

  it('carries the products in a row as a variable of its style', () => {
    expect(html({ columns: 3 })).toContain('--msf-slides:3');
  });

  it('draws the sort as a native list with the four stored values and no name before the page is live', () => {
    const out = html({ sort: true });
    expect([...out.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1])).toEqual(['default', 'priceAsc', 'priceDesc', 'name']);
    expect(out).not.toMatch(/<select[^>]*name=/);
  });

  it('shows the controls that are on as a preview in the editor', () => {
    const out = html({ search: true, sort: true, editor: true });
    expect(out).toMatch(/<input[^>]*disabled/);
    expect(out).toMatch(/<select[^>]*disabled/);
  });
});

describe('ProductList in the browser', () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    window.localStorage.clear();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  const mount = (props: Record<string, unknown> = {}) =>
    act(async () =>
      root.render(
        <>
          <PortalHost />
          <ProductList id="pl" products={catalog} shop {...props} />
        </>,
      ),
    );
  const cards = () => [...host.querySelectorAll<HTMLElement>('[data-product-card]')];
  const shown = () => cards().filter((c) => !c.hidden).sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0)).map((c) => c.querySelector('h3')!.textContent);
  const click = (label: string) => act(async () => host.querySelector(`button[aria-label="${label}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  const buttonWith = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;
  async function type(el: HTMLInputElement, value: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  const search = () => host.querySelector('input[type="search"]') as HTMLInputElement;
  const sortBox = () => host.querySelector('[role="combobox"]') as HTMLElement;
  const option = (text: string) => [...document.querySelectorAll('#msf-portal [role="option"]')].find((o) => o.textContent === text) as HTMLElement;

  it('has no controls that are off', async () => {
    await mount();
    expect(host.querySelector('input, select, [role="combobox"]')).toBeNull();
    expect(shown()).toHaveLength(5);
  });

  it('finds products by name, and says when nothing is found', async () => {
    await mount({ search: true });
    await type(search(), 'TEA');
    expect(shown()).toEqual(['Green tea', 'Mint tea']);
    await type(search(), 'zzz');
    expect(shown()).toEqual([]);
    expect(host.textContent).toContain('Nothing found');
    await type(search(), '');
    expect(shown()).toHaveLength(5);
    expect(host.textContent).not.toContain('Nothing found');
  });

  it('sorts by price and by name', async () => {
    await mount({ sort: true });
    const choose = async (text: string) => {
      await act(async () => sortBox().click());
      await act(async () => option(text).click());
    };
    await choose('Price: low to high');
    expect(shown()[0]).toBe('Black coffee');
    await choose('Price: high to low');
    expect(shown()[0]).toBe('Cocoa');
    await choose('Name');
    expect(shown()).toEqual(['Black coffee', 'Cocoa', 'Espresso beans', 'Green tea', 'Mint tea']);
  });

  it('keeps the sort out of a form around it and keeps its values', async () => {
    await act(async () =>
      root.render(
        <form>
          <PortalHost />
          <ProductList id="pl" products={catalog} shop sort search />
        </form>,
      ),
    );
    const form = host.querySelector('form')!;
    expect(host.querySelectorAll('[name]')).toHaveLength(0);
    await act(async () => sortBox().click());
    expect([...document.querySelectorAll('#msf-portal [role="option"]')].map((o) => o.textContent)).toEqual(['Default order', 'Price: low to high', 'Price: high to low', 'Name']);
    await act(async () => option('Name').click());
    expect([...new FormData(form).entries()]).toEqual([]);
  });

  it('turns the pages with the buttons and goes back to the first page after a search', async () => {
    await mount({ pagination: true, pageSize: 2, search: true });
    expect(shown()).toEqual(['Green tea', 'Black coffee']);
    expect(host.textContent).toContain('Page 1 of 3');
    await click('Next page');
    expect(shown()).toEqual(['Espresso beans', 'Mint tea']);
    await type(search(), 'tea');
    expect(shown()).toEqual(['Green tea', 'Mint tea']);
    expect(host.textContent).not.toContain('Page 2');
  });

  it('shows more products with Show more, and takes the button away at the end', async () => {
    await mount({ loadMore: true, pageSize: 2 });
    expect(shown()).toHaveLength(2);
    await act(async () => buttonWith('Show more')!.click());
    expect(shown()).toHaveLength(4);
    await act(async () => buttonWith('Show more')!.click());
    expect(shown()).toHaveLength(5);
    expect(buttonWith('Show more')).toBeUndefined();
  });

  it('tells how many of the found products are shown', async () => {
    await mount({ showSummary: true, pagination: true, pageSize: 2, search: true });
    expect(host.textContent).toContain('Showing 2 of 5');
    await type(search(), 'tea');
    expect(host.textContent).toContain('Showing 2 of 2');
  });

  it('ignores pages and Show more in a carousel', async () => {
    await mount({ layout: 'carousel', pagination: true, pageSize: 2 });
    expect(shown()).toHaveLength(5);
    expect(host.textContent).not.toContain('Page 1');
  });

  it('shows only the products the visitor looked at, the latest first, and ignores ones the site does not have', async () => {
    for (const id of ['p3', 'gone', 'p1']) recordRecent(id);
    await mount({ source: 'recent' });
    expect(shown()).toEqual(['Green tea', 'Espresso beans']);
  });

  it('says there is nothing yet when the visitor has looked at nothing', async () => {
    await mount({ source: 'recent' });
    expect(shown()).toEqual([]);
    expect(host.textContent).toContain('You have not viewed any products yet');
  });

  it('searches among the recent products only', async () => {
    for (const id of ['p4', 'p1']) recordRecent(id);
    await mount({ source: 'recent', search: true });
    await type(search(), 'tea');
    expect(shown()).toEqual(['Green tea', 'Mint tea']);
    await type(search(), 'cocoa');
    expect(shown()).toEqual([]);
    expect(host.textContent).toContain('Nothing found');
  });

  it('puts a product on the wish list with the heart, and takes it off again', async () => {
    await mount();
    const heart = () => host.querySelector('button[aria-label="Add to wishlist"], button[aria-label="Remove from wishlist"]') as HTMLButtonElement;
    expect(heart().getAttribute('aria-pressed')).toBe('false');
    await act(async () => heart().click());
    expect(JSON.parse(window.localStorage.getItem('msf:wishlist')!)).toEqual(['p1']);
    expect(heart().getAttribute('aria-pressed')).toBe('true');
    await act(async () => heart().click());
    expect(JSON.parse(window.localStorage.getItem('msf:wishlist')!)).toEqual([]);
  });

  it('shows a heart that is already on for a product on the wish list', async () => {
    window.localStorage.setItem('msf:wishlist', JSON.stringify(['p1']));
    await mount();
    expect(host.querySelector('button[aria-label="Remove from wishlist"]')?.getAttribute('aria-pressed')).toBe('true');
  });
});
