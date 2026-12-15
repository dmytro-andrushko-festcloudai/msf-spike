// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OnClick, PageNode } from '@msf/block-schema';
import { OnClickField } from './on-click-field';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const node = (type: string, props: Record<string, unknown>, children?: PageNode[]): PageNode =>
  ({ type, props: { ...props, ...(children ? { children } : {}) } }) as PageNode;

const page: PageNode[] = [
  node('Stack', { id: 'hero', displayName: 'Hero banner' }, [node('Button', { id: 'cta', label: 'Go' })]),
  node('Stack', { id: 'popup', displayName: 'Subscribe popup' }, []),
];

let host: HTMLElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn<(click: OnClick) => void>>;

const render = (value: OnClick, extra: { hasProduct?: boolean; page?: PageNode[] } = {}) =>
  act(async () =>
    root.render(<OnClickField value={value} onChange={onChange} page={extra.page ?? page} selfId="cta" hasProduct={extra.hasProduct ?? false} />),
  );

const control = (label: string) => host.querySelector(`[aria-label="${label}"]`) as HTMLInputElement & HTMLSelectElement;

async function set(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}

beforeEach(() => {
  onChange = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('OnClickField', () => {
  it('shows the choices that fit, and says why a choice is unavailable', async () => {
    await render({ kind: 'none' }, { page: [node('Button', { id: 'cta', label: 'Go' })] });
    const labels = [...control('On click').querySelectorAll('option')].map((o) => o.textContent);
    expect(labels).toEqual(['Do nothing', 'Open a link', 'Scroll to a section', 'Show another block', 'Hide another block', 'Show or hide another block', 'Open a popup', 'Close a popup', 'Next slide', 'Previous slide']);
    const scroll = control('On click').querySelector('option[value="scroll"]') as HTMLOptionElement;
    expect(scroll.disabled).toBe(true);
    expect(scroll.title).toBe('This page has no named blocks yet: give a block a name first');
  });

  it('offers add to cart only when the page has a product', async () => {
    await render({ kind: 'none' });
    expect(control('On click').querySelector('option[value="addToCart"]')).toBeNull();
    await render({ kind: 'none' }, { hasProduct: true });
    expect(control('On click').querySelector('option[value="addToCart"]')).not.toBeNull();
  });

  it('writes a link once an address is typed, and the new-tab choice with it', async () => {
    await render({ kind: 'none' });
    await set(control('On click'), 'link');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'none' });
    await set(control('Link address'), '/catalog');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'link', href: '/catalog', newTab: false });
    await act(async () => control('Open in a new tab').click());
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'link', href: '/catalog', newTab: true });
  });

  it('refuses an address that is not allowed, in plain words, and does not write it', async () => {
    await render({ kind: 'link', href: '/ok', newTab: false });
    await set(control('Link address'), 'javascript:alert(1)');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Link must start with "/" or "https://"');
    expect(onChange).not.toHaveBeenCalled();
    await set(control('Link address'), '/fine');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'link', href: '/fine', newTab: false });
  });

  it('scrolls to a named block, by its name', async () => {
    await render({ kind: 'none' });
    await set(control('On click'), 'scroll');
    const blocks = [...control('Block').querySelectorAll('option')].map((o) => o.textContent);
    expect(blocks).toEqual(['Choose a block', 'Hero banner', 'Subscribe popup']);
    await set(control('Block'), 'popup');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'scroll', id: 'popup' });
  });

  it('shows, hides or toggles another block', async () => {
    await render({ kind: 'none' });
    await set(control('On click'), 'hide');
    await set(control('Block'), 'popup');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'popup', method: 'hide' });
  });

  it('opens or closes a popup chosen by its name', async () => {
    const withPopup = [node('Button', { id: 'cta', label: 'Go' }), node('Modal', { id: 'sub', displayName: 'Subscribe' }, [])];
    await render({ kind: 'none' }, { page: withPopup });
    await set(control('On click'), 'open');
    expect([...control('Popup').querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Choose a popup', 'Subscribe']);
    await set(control('Popup'), 'sub');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'sub', method: 'open' });
    await set(control('On click'), 'close');
    await set(control('Popup'), 'sub');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'sub', method: 'close' });
  });

  it('moves a carousel chosen by its name', async () => {
    const withCarousel = [node('Button', { id: 'cta', label: 'Go' }), node('Carousel', { id: 'offers', displayName: 'Offers' }, [])];
    await render({ kind: 'none' }, { page: withCarousel });
    await set(control('On click'), 'next');
    expect([...control('Carousel').querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Choose a carousel', 'Offers']);
    await set(control('Carousel'), 'offers');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'offers', method: 'next' });
  });

  it('drops the previous choice as soon as another one is picked', async () => {
    await render({ kind: 'link', href: '/a', newTab: true });
    await set(control('On click'), 'scroll');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'none' });
    await set(control('On click'), 'addToCart');
  });

  it('shows the stored choice', async () => {
    await render({ kind: 'invoke', target: 'popup', method: 'toggle' });
    expect(control('On click').value).toBe('toggle');
    expect(control('Block').value).toBe('popup');
    await render({ kind: 'link', href: '/a', newTab: true });
    expect(control('Link address').value).toBe('/a');
    expect(control('Open in a new tab').checked).toBe(true);
  });

  it('follows the page when the choice is changed from outside, for example by undo', async () => {
    await render({ kind: 'link', href: '/a', newTab: false });
    await render({ kind: 'none' });
    expect(control('On click').value).toBe('none');
    expect(control('Link address')).toBeNull();
  });
});

describe('OnClickField quantity', () => {
  const qtyPage: PageNode[] = [node('Input', { id: 'qty', type: 'number', displayName: 'How many' }), node('Button', { id: 'cta', label: 'Buy' })];

  it('offers the number fields of the page for add to cart, and always one by default', async () => {
    await render({ kind: 'addToCart' }, { hasProduct: true, page: qtyPage });
    const select = control('Quantity field');
    expect([...select.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Always one', 'How many']);
    expect(select.value).toBe('');
  });

  it('stores the chosen field, and goes back to one when it is cleared', async () => {
    await render({ kind: 'addToCart' }, { hasProduct: true, page: qtyPage });
    await set(control('Quantity field'), 'qty');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'addToCart', quantityFrom: 'qty' });
    await set(control('Quantity field'), '');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'addToCart' });
  });

  it('says what is missing when the page has no number field', async () => {
    await render({ kind: 'addToCart' }, { hasProduct: true, page: [node('Button', { id: 'cta', label: 'Buy' })] });
    expect(host.textContent).toContain('Add a number field to this page to let visitors choose how many');
  });

  it('is not shown for other choices', async () => {
    await render({ kind: 'none' }, { hasProduct: true, page: qtyPage });
    expect(host.querySelector('[aria-label="Quantity field"]')).toBeNull();
  });
});

