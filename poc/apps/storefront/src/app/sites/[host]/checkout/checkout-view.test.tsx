// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CheckoutView } from './checkout-view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

const tea = { productId: 'tea', name: 'Green tea', price: 5, quantity: 2, imageUrl: '/media/tea.png' };
const mug = { productId: 'mug', name: 'Mug', price: 10.5, quantity: 1, imageUrl: 'javascript:alert(1)' };

async function show(props: Parameters<typeof CheckoutView>[0] = {}) {
  window.localStorage.setItem('msf.cart', JSON.stringify([tea, mug]));
  await act(async () => root.render(<CheckoutView {...props} />));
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

describe('the checkout page', () => {
  it('has a way back to the cart and a title', async () => {
    await show({ prefix: '/en' });
    expect(host.querySelector('nav a[href="/en/cart"]')?.textContent).toBe('Cart');
    expect(host.querySelector('h1')?.textContent).toBe('My order');
  });

  it('lists the lines read-only, with a picture only from a safe address', async () => {
    await show();
    const items = host.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]!.querySelector('img')?.getAttribute('src')).toBe('/media/tea.png');
    expect(items[0]!.textContent).toContain('10.00');
    expect(items[1]!.querySelector('img')).toBeNull();
    expect(host.querySelectorAll('li button, li input')).toHaveLength(0);
  });

  it('groups the existing fields in a numbered section of the form', async () => {
    await show();
    const form = host.querySelector('form')!;
    const section = form.querySelector('fieldset')!;
    expect(section.querySelector('legend')?.textContent).toBe('1. Your details');
    expect(section.querySelector('input[name="name"]')).not.toBeNull();
    expect(section.querySelector('input[name="phone"]')).not.toBeNull();
    expect(form.querySelectorAll('input')).toHaveLength(2);
    expect(host.querySelectorAll('fieldset')).toHaveLength(1);
  });

  it('shows the total from the cart and a place order button of the form', async () => {
    await show();
    const summary = host.querySelector('[data-testid="checkout-summary"]')!;
    expect(summary.textContent).toContain('Order total');
    expect(summary.textContent).toContain('3 pcs');
    expect(summary.textContent).toContain('20.50');
    const button = summary.querySelector('button[type="submit"]')!;
    expect(button.textContent).toBe('Place order');
    expect(button.getAttribute('form')).toBe(host.querySelector('form')!.id);
    expect(button.getAttribute('form')).toBeTruthy();
  });

  it('links to the terms and privacy pages only when the site has them', async () => {
    await show({ prefix: '/en', terms: true, privacy: true });
    expect(host.querySelector('a[href="/en/terms"]')?.textContent).toBe('Terms of service');
    expect(host.querySelector('a[href="/en/privacy"]')?.textContent).toBe('Privacy policy');
    await show({ prefix: '/en', terms: true });
    expect(host.querySelector('a[href="/en/privacy"]')).toBeNull();
    await show({ prefix: '/en' });
    expect(host.querySelector('a[href="/en/terms"]')).toBeNull();
    expect(host.textContent).not.toContain('By placing the order');
  });

  it('speaks the language of the site', async () => {
    await show({ locale: 'uk' });
    expect(host.querySelector('h1')?.textContent).not.toBe('My order');
    expect(host.querySelector('legend')?.textContent).not.toContain('Your details');
  });

  it('shows only the empty message with an empty cart', async () => {
    await act(async () => root.render(<CheckoutView />));
    expect(host.textContent).toContain('Your cart is empty');
    expect(host.querySelector('form')).toBeNull();
  });
});
