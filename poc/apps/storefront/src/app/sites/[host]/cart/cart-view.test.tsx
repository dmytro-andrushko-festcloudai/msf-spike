// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readCart, writeCart } from '@msf/blocks';
import { CartView } from './cart-view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

const tea = { productId: 'tea', name: 'Green tea', price: 5, quantity: 2, imageUrl: '/media/tea.png', compareAtPrice: 8 };
const mug = { productId: 'mug', name: 'Mug', price: 10.5, quantity: 1 };

async function show(props: { prefix?: string; locale?: string } = {}) {
  await act(async () => root.render(<CartView {...props} />));
}

beforeEach(() => {
  window.localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('the cart page', () => {
  it('has the title, a way back to the catalogue and the summary of the order', async () => {
    window.localStorage.setItem('msf.cart', JSON.stringify([tea, mug]));
    await show({ prefix: '/en' });
    expect(host.querySelector('h1')?.textContent).toBe('My cart');
    expect(host.querySelector('a[href="/en/products"]')?.textContent).toBe('Continue shopping');
    expect(host.querySelector('a[href="/en/checkout"]')?.textContent).toBe('Checkout');
    const summary = host.querySelector('[data-testid="cart-summary"]')!;
    expect(summary.textContent).toContain('Order total');
    expect(summary.textContent).toContain('3 pcs');
    expect(summary.textContent).toContain('20.50');
  });

  it('shows each line with its picture, prices, stepper, total and a remove button named after the product', async () => {
    window.localStorage.setItem('msf.cart', JSON.stringify([tea, mug]));
    await show();
    const lines = host.querySelectorAll('li');
    expect(lines).toHaveLength(2);
    const first = lines[0]!;
    expect(first.querySelector('img')?.getAttribute('src')).toBe('/media/tea.png');
    expect(first.textContent).toContain('Green tea');
    expect(first.querySelector('s')?.textContent).toBe('8.00');
    expect(first.textContent).toContain('10.00');
    expect(first.querySelector('button[aria-label="Remove Green tea"]')).not.toBeNull();
    expect(first.querySelector('button[aria-label="Increase quantity"]')).not.toBeNull();
    expect(first.querySelector('button[aria-label="Decrease quantity"]')).not.toBeNull();
    expect((first.querySelector('input[type="number"]') as HTMLInputElement).value).toBe('2');
    expect(lines[1]!.querySelector('img')).toBeNull();
    expect(lines[1]!.querySelector('s')).toBeNull();
  });

  it('does not draw a picture whose address is not safe', async () => {
    window.localStorage.setItem('msf.cart', JSON.stringify([{ ...mug, imageUrl: 'javascript:alert(1)' }]));
    await show();
    expect(host.querySelector('img')).toBeNull();
  });

  it('changes the quantity with the buttons and the field, and the totals follow', async () => {
    window.localStorage.setItem('msf.cart', JSON.stringify([tea]));
    await show();
    await act(async () => (host.querySelector('button[aria-label="Increase quantity"]') as HTMLButtonElement).click());
    expect(readCart()[0]!.quantity).toBe(3);
    expect(host.querySelector('[data-testid="cart-summary"]')!.textContent).toContain('15.00');
    await act(async () => (host.querySelector('button[aria-label="Decrease quantity"]') as HTMLButtonElement).click());
    expect(readCart()[0]!.quantity).toBe(2);
  });

  it('stops the stepper at 1 and at 99', async () => {
    window.localStorage.setItem('msf.cart', JSON.stringify([{ ...mug, quantity: 1 }]));
    await show();
    expect((host.querySelector('button[aria-label="Decrease quantity"]') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => writeCart([{ ...mug, quantity: 99 }]));
    expect((host.querySelector('button[aria-label="Increase quantity"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('removes a line', async () => {
    window.localStorage.setItem('msf.cart', JSON.stringify([tea, mug]));
    await show();
    await act(async () => (host.querySelector('button[aria-label="Remove Mug"]') as HTMLButtonElement).click());
    expect(readCart().map((l) => l.productId)).toEqual(['tea']);
  });

  it('speaks the language of the address', async () => {
    window.localStorage.setItem('msf.cart', JSON.stringify([mug]));
    await show({ locale: 'uk' });
    expect(host.querySelector('h1')?.textContent).toBe('Мій кошик'); // uk-input
  });
});

describe('the empty cart', () => {
  it('says so under the same title and shows no summary', async () => {
    await show({ prefix: '/en' });
    expect(host.querySelector('h1')?.textContent).toBe('My cart');
    expect(host.querySelector('a[href="/en/products"]')).not.toBeNull();
    expect(host.textContent).toContain('Your cart is empty');
    expect(host.querySelector('[data-testid="cart-summary"]')).toBeNull();
    expect(host.querySelector('a[href$="/checkout"]')).toBeNull();
  });
});
