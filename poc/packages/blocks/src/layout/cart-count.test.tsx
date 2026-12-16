// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CART_EVENT, writeCart } from '../shop/cart';
import { CartCount } from './cart-count';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const line = (productId: string, quantity: number) => ({ productId, name: productId, price: 1, quantity });

describe('CartCount', () => {
  it('draws nothing on the server, so the HTML does not depend on the cart', () => {
    expect(renderToStaticMarkup(<CartCount locale="en" />)).toBe('');
  });

  describe('in the browser', () => {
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
    const mount = (locale = 'en') => act(async () => root.render(<CartCount locale={locale} />));

    it('shows nothing for an empty cart', async () => {
      await mount();
      expect(host.textContent).toBe('');
    });

    it('shows the number of items of the cart after it mounts, and says it for screen readers', async () => {
      window.localStorage.setItem('msf.cart', JSON.stringify([line('a', 2), line('b', 3)]));
      await mount();
      expect(host.querySelector('[data-cart-count]')?.textContent).toBe('5');
      expect(host.textContent).toContain('Items in cart: 5');
      expect(host.querySelector('[data-cart-count]')?.getAttribute('aria-hidden')).toBe('true');
    });

    it('says it in the language of the page', async () => {
      window.localStorage.setItem('msf.cart', JSON.stringify([line('a', 1)]));
      await mount('uk');
      expect(host.textContent).not.toContain('Items in cart');
    });

    it('updates when the cart changes', async () => {
      await mount();
      await act(async () => writeCart([line('a', 1)]));
      expect(host.querySelector('[data-cart-count]')?.textContent).toBe('1');
      await act(async () => writeCart([line('a', 1), line('b', 1)]));
      expect(host.querySelector('[data-cart-count]')?.textContent).toBe('2');
      await act(async () => writeCart([]));
      expect(host.textContent).toBe('');
    });

    it('listens to the cart event of the page and to another tab', async () => {
      await mount();
      window.localStorage.setItem('msf.cart', JSON.stringify([line('a', 4)]));
      await act(async () => {
        window.dispatchEvent(new Event(CART_EVENT));
      });
      expect(host.querySelector('[data-cart-count]')?.textContent).toBe('4');
      window.localStorage.setItem('msf.cart', JSON.stringify([line('a', 7)]));
      await act(async () => {
        window.dispatchEvent(new Event('storage'));
      });
      expect(host.querySelector('[data-cart-count]')?.textContent).toBe('7');
    });

    it('shows a number from a tampered cart as nothing, and caps a large one', async () => {
      window.localStorage.setItem('msf.cart', '{"not":"a list"}');
      await mount();
      expect(host.textContent).toBe('');
      window.localStorage.setItem('msf.cart', JSON.stringify(Array.from({ length: 20 }, (_, i) => line(`p${i}`, 99))));
      await act(async () => {
        window.dispatchEvent(new Event(CART_EVENT));
      });
      expect(host.querySelector('[data-cart-count]')?.textContent).toBe('99+');
      expect(host.textContent).toContain('Items in cart: 99+');
      expect(host.textContent).not.toMatch(/\d{4}/);
    });

    it('counts only the lines the cart accepts, so a line with a huge quantity does not show', async () => {
      window.localStorage.setItem('msf.cart', JSON.stringify([{ productId: 'a', name: 'a', price: 1, quantity: 1000000 }, { name: 'no id', price: 1, quantity: 2 }]));
      await mount();
      expect(host.textContent).toBe('');
    });

    it('stops listening when it is removed', async () => {
      await mount();
      await act(async () => root.render(<div />));
      await act(async () => writeCart([line('a', 1)]));
      expect(host.textContent).toBe('');
    });
  });
});
