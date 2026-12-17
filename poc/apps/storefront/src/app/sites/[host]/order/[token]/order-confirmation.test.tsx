// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { OrderConfirmation } from './order-confirmation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('the order confirmation', () => {
  it('thanks the visitor, shows the order and links to the home page', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const order = { number: 7, total: 20.5, lines: [{ productId: 'tea', name: 'Green tea', price: 5, quantity: 2 }] };
    await act(async () => root.render(<OrderConfirmation order={order} prefix="/en" locale="en" />));
    expect(host.querySelector('h1')?.textContent).toBe('Thank you for your order!');
    expect(host.textContent).toContain('Your order was received and is being processed.');
    expect(host.textContent).toContain('Order #7');
    expect(host.textContent).toContain('Green tea');
    expect(host.textContent).toContain('20.50');
    expect(host.querySelector('a[href="/en/"]')?.textContent).toBe('Back to the home page');
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => root.render(<OrderConfirmation order={order} prefix="" locale="pl" />));
    expect(host.querySelector('h1')?.textContent).not.toBe('Thank you for your order!');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/');
  });
});
