// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddToCart } from './add-to-cart';
import { readCart } from './cart';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const product = { id: 'p1', name: 'Tea', price: 5 };

describe('AddToCart on the server', () => {
  it('draws a plain button that adds to the cart', () => {
    const out = renderToStaticMarkup(<AddToCart product={product} enabled />);
    expect(out).toMatch(/<button[^>]*type="button"/);
    expect(out).toContain('Add to cart');
    expect(out).not.toContain('aria-disabled="true"');
  });

  it('keeps an unavailable product in the tab order: it is marked unavailable, not switched off', () => {
    const out = renderToStaticMarkup(<AddToCart product={product} enabled={false} />);
    expect(out).toContain('aria-disabled="true"');
    expect(out).not.toMatch(/ disabled(=|>| )/);
  });

  it('says why a product that is out of stock cannot be added', () => {
    const out = renderToStaticMarkup(<AddToCart product={product} enabled={false} outOfStock />);
    expect(out).toContain('Out of stock');
    expect(out).not.toContain('Add to cart');
  });

  it('speaks the language of the page', () => {
    expect(renderToStaticMarkup(<AddToCart product={product} enabled={false} outOfStock locale="pl" />)).toContain('Brak w magazynie');
  });
});

describe('AddToCart in the browser', () => {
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
  const mount = (props: { enabled: boolean; outOfStock?: boolean }) => act(async () => root.render(<AddToCart product={product} {...props} />));
  const button = () => host.querySelector('button')!;

  it('puts the product in the cart', async () => {
    await mount({ enabled: true });
    await act(async () => button().click());
    await act(async () => button().click());
    expect(readCart()).toEqual([{ productId: 'p1', name: 'Tea', price: 5, quantity: 2 }]);
  });

  it('can be reached with the keyboard when unavailable, but does nothing', async () => {
    await mount({ enabled: false, outOfStock: true });
    expect(button().disabled).toBe(false);
    expect(button().tabIndex).toBe(0);
    act(() => button().focus());
    expect(document.activeElement).toBe(button());
    await act(async () => button().click());
    await act(async () => {
      button().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      button().dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
    });
    expect(readCart()).toEqual([]);
    expect(button().getAttribute('aria-disabled')).toBe('true');
  });

  it('is available again when the product is back', async () => {
    await mount({ enabled: false });
    await mount({ enabled: true });
    expect(button().getAttribute('aria-disabled')).not.toBe('true');
    await act(async () => button().click());
    expect(readCart()).toHaveLength(1);
  });
});
