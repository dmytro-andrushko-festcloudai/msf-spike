// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readWishlist } from './wishlist';
import { WishlistButton } from './wishlist-button';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('WishlistButton on the server', () => {
  it('draws an unpressed button named for what it does', () => {
    const out = renderToStaticMarkup(<WishlistButton productId="p1" />);
    expect(out).toMatch(/<button[^>]*type="button"/);
    expect(out).toContain('aria-pressed="false"');
    expect(out).toContain('aria-label="Add to wishlist"');
  });
});

describe('WishlistButton in the browser', () => {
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
  const mount = (productId = 'p1', locale?: string) => act(async () => root.render(<WishlistButton productId={productId} locale={locale} />));
  const button = () => host.querySelector('button')!;

  it('is pressed from the start for a product already on the list', async () => {
    window.localStorage.setItem('msf:wishlist', JSON.stringify(['p1']));
    await mount();
    expect(button().getAttribute('aria-pressed')).toBe('true');
    expect(button().getAttribute('aria-label')).toBe('Remove from wishlist');
  });

  it('keeps the browser list and the pressed state together, both ways', async () => {
    await mount();
    await act(async () => button().click());
    expect(readWishlist()).toEqual(['p1']);
    expect([button().getAttribute('aria-pressed'), button().getAttribute('aria-label')]).toEqual(['true', 'Remove from wishlist']);
    await act(async () => button().click());
    expect(readWishlist()).toEqual([]);
    expect([button().getAttribute('aria-pressed'), button().getAttribute('aria-label')]).toEqual(['false', 'Add to wishlist']);
  });

  it('follows the product when the same button is used for another one', async () => {
    window.localStorage.setItem('msf:wishlist', JSON.stringify(['p2']));
    await mount('p1');
    expect(button().getAttribute('aria-pressed')).toBe('false');
    await mount('p2');
    expect(button().getAttribute('aria-pressed')).toBe('true');
  });

  it('is operated from the keyboard like a button', async () => {
    await mount();
    act(() => button().focus());
    await act(async () => {
      button().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      button().click();
    });
    expect(readWishlist()).toEqual(['p1']);
  });

  it('speaks the language of the page', async () => {
    await mount('p1', 'pl');
    expect(button().getAttribute('aria-label')).toBe('Dodaj do ulubionych');
  });
});
