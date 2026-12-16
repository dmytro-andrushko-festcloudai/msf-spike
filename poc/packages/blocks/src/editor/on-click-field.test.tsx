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

const closeList = () => act(async () => void document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
const control = (label: string) => host.querySelector(`[aria-label="${label}"]`) as HTMLInputElement & HTMLButtonElement;
const switchOf = () => host.querySelector('[role="switch"]') as HTMLElement | null;

// A list is a button that opens a popup of options: reading it is opening it, choosing is clicking an option by its label.
const optionsOf = async (label: string) => {
  await act(async () => control(label).click());
  const list = document.getElementById(control(label).getAttribute('aria-controls') ?? '')!;
  const options = [...list.querySelectorAll<HTMLElement>('[role="option"]')];
  return { options, names: options.map((o) => o.textContent) };
};
const choose = async (label: string, name: string) => {
  const { options } = await optionsOf(label);
  const option = options.find((o) => o.textContent === name);
  if (!option) throw new Error(`No option ${name} in ${label}`);
  await act(async () => option.click());
};
const type = (el: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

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
    const { names: labels, options } = await optionsOf('On click');
    expect(labels).toEqual(['Do nothing', 'Open a link', 'Scroll to a section', 'Show another block', 'Hide another block', 'Show or hide another block', 'Open a popup', 'Close a popup', 'Next slide', 'Previous slide']);
    const scroll = options.find((o) => o.textContent === 'Scroll to a section')!;
    expect(scroll.getAttribute('aria-disabled')).toBe('true');
    expect(scroll.title).toBe('This page has no named blocks yet: give a block a name first');
  });

  it('offers add to cart only when the page has a product', async () => {
    await render({ kind: 'none' });
    expect((await optionsOf('On click')).names).not.toContain('Add to cart');
    await closeList();
    await render({ kind: 'none' }, { hasProduct: true });
    expect((await optionsOf('On click')).names).toContain('Add to cart');
  });

  it('writes a link once an address is typed, and the new-tab choice with it', async () => {
    await render({ kind: 'none' });
    await choose('On click', 'Open a link');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'none' });
    await type(control('Link address'), '/catalog');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'link', href: '/catalog', newTab: false });
    await act(async () => switchOf()!.click());
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'link', href: '/catalog', newTab: true });
  });

  it('refuses an address that is not allowed, in plain words, and does not write it', async () => {
    await render({ kind: 'link', href: '/ok', newTab: false });
    await type(control('Link address'), 'javascript:alert(1)');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Link must start with "/" or "https://"');
    expect(onChange).not.toHaveBeenCalled();
    await type(control('Link address'), '/fine');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'link', href: '/fine', newTab: false });
  });

  it('scrolls to a named block, by its name', async () => {
    await render({ kind: 'none' });
    await choose('On click', 'Scroll to a section');
    expect((await optionsOf('Block')).names).toEqual(['Choose a block', 'Hero banner', 'Subscribe popup']);
    await closeList();
    await choose('Block', 'Subscribe popup');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'scroll', id: 'popup' });
  });

  it('shows, hides or toggles another block', async () => {
    await render({ kind: 'none' });
    await choose('On click', 'Hide another block');
    await choose('Block', 'Subscribe popup');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'popup', method: 'hide' });
  });

  it('opens or closes a popup chosen by its name', async () => {
    const withPopup = [node('Button', { id: 'cta', label: 'Go' }), node('Modal', { id: 'sub', displayName: 'Subscribe' }, [])];
    await render({ kind: 'none' }, { page: withPopup });
    await choose('On click', 'Open a popup');
    expect((await optionsOf('Popup')).names).toEqual(['Choose a popup', 'Subscribe']);
    await closeList();
    await choose('Popup', 'Subscribe');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'sub', method: 'open' });
    await choose('On click', 'Close a popup');
    await choose('Popup', 'Subscribe');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'sub', method: 'close' });
  });

  it('moves a carousel chosen by its name', async () => {
    const withCarousel = [node('Button', { id: 'cta', label: 'Go' }), node('Carousel', { id: 'offers', displayName: 'Offers' }, [])];
    await render({ kind: 'none' }, { page: withCarousel });
    await choose('On click', 'Next slide');
    expect((await optionsOf('Carousel')).names).toEqual(['Choose a carousel', 'Offers']);
    await closeList();
    await choose('Carousel', 'Offers');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'invoke', target: 'offers', method: 'next' });
  });

  it('drops the previous choice as soon as another one is picked', async () => {
    await render({ kind: 'link', href: '/a', newTab: true });
    await choose('On click', 'Scroll to a section');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'none' });
  });

  it('shows the stored choice', async () => {
    await render({ kind: 'invoke', target: 'popup', method: 'toggle' });
    expect(control('On click').textContent).toBe('Show or hide another block');
    expect(control('Block').textContent).toBe('Subscribe popup');
    await render({ kind: 'link', href: '/a', newTab: true });
    expect(control('Link address').value).toBe('/a');
    expect(switchOf()!.getAttribute('aria-checked')).toBe('true');
  });

  it('follows the page when the choice is changed from outside, for example by undo', async () => {
    await render({ kind: 'link', href: '/a', newTab: false });
    await render({ kind: 'none' });
    expect(control('On click').textContent).toBe('Do nothing');
    expect(control('Link address')).toBeNull();
  });
});

describe('OnClickField quantity', () => {
  const qtyPage: PageNode[] = [node('Input', { id: 'qty', type: 'number', displayName: 'How many' }), node('Button', { id: 'cta', label: 'Buy' })];

  it('offers the number fields of the page for add to cart, and always one by default', async () => {
    await render({ kind: 'addToCart' }, { hasProduct: true, page: qtyPage });
    expect(control('Quantity field').textContent).toBe('Always one');
    expect((await optionsOf('Quantity field')).names).toEqual(['Always one', 'How many']);
  });

  it('stores the chosen field, and goes back to one when it is cleared', async () => {
    await render({ kind: 'addToCart' }, { hasProduct: true, page: qtyPage });
    await choose('Quantity field', 'How many');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'addToCart', quantityFrom: 'qty' });
    await render({ kind: 'addToCart', quantityFrom: 'qty' }, { hasProduct: true, page: qtyPage });
    await choose('Quantity field', 'Always one');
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

