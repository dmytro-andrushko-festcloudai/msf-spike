import { describe, expect, it } from 'vitest';
import { ATTRIBUTE_NAMES, closestAction, dispatch, type DispatchDeps } from './dispatch';

function deps(overrides: Partial<DispatchDeps> = {}, elements: Record<string, { hidden: boolean }> = {}, fields: Record<string, string> = {}) {
  const quantities: number[] = [];
  const calls: { cart: unknown[]; wishlist: string[]; steps: [string, number][]; dialogs: [string, string][]; slides: [string, string][]; pages: [string, number][] } = { cart: [], wishlist: [], steps: [], dialogs: [], slides: [], pages: [] };
  const value: DispatchDeps = {
    addToCart: (item, quantity) => (quantities.push(quantity), calls.cart.push(item)),
    quantityOf: (id) => (Object.hasOwn(fields, id) ? fields[id]! : null),
    toggleWishlist: (id) => calls.wishlist.push(id),
    element: (id) => (Object.hasOwn(elements, id) ? elements[id]! : null),
    stepNumber: (id, direction) => calls.steps.push([id, direction]),
    dialog: (id, change) => calls.dialogs.push([id, change]),
    slide: (id, direction) => calls.slides.push([id, direction]),
    page: (id, page) => calls.pages.push([id, page]),
    ...overrides,
  };
  return { deps: value, calls, quantities };
}

const add = (extra: Record<string, string> = {}) => ({ action: 'addToCart', product: 'p1', name: 'Mug', price: '100', ...extra });

describe('addToCart with a quantity', () => {
  const withField = (raw: string | undefined, extra: Record<string, string> = {}) => {
    const made = deps({}, {}, raw === undefined ? {} : { qty: raw });
    dispatch(add({ quantityfrom: 'qty', ...extra }), made.deps);
    return made.quantities;
  };

  it('adds one when no field is named', () => {
    const { deps: d, quantities } = deps();
    dispatch(add(), d);
    expect(quantities).toEqual([1]);
  });

  it('adds the whole number from 1 to 99 that the field holds', () => {
    for (const raw of ['1', '3', '10', '99']) expect(withField(raw), raw).toEqual([Number(raw)]);
  });

  it.each(['0', '-1', '1.5', '1e9', '100', 'abc', '', ' 3', '3 ', '03', '0x10', '99999999999999999999'])('adds one when the field holds %j', (raw) => {
    expect(withField(raw)).toEqual([1]);
  });

  it('adds one when the field is missing or the name is not a safe id, and never reads the unsafe one', () => {
    expect(withField(undefined)).toEqual([1]);
    const read: string[] = [];
    const made = deps({ quantityOf: (id) => (read.push(id), '5') });
    dispatch(add({ quantityfrom: 'a b' }), made.deps);
    expect(made.quantities).toEqual([1]);
    expect(read).toEqual([]);
  });

  it('keeps the price and the name from the attributes, whatever the field holds', () => {
    const made = deps({}, {}, { qty: '7' });
    dispatch(add({ quantityfrom: 'qty', price: '100' }), made.deps);
    expect(made.calls.cart).toEqual([{ productId: 'p1', name: 'Mug', price: 100 }]);
  });
});

describe('addToCart', () => {
  it('adds the product described by the attributes', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(add(), d)).toEqual({ handled: true, action: 'addToCart' });
    expect(calls.cart).toEqual([{ productId: 'p1', name: 'Mug', price: 100 }]);
  });

  it('accepts a price with decimals and zero', () => {
    const { deps: d, calls } = deps();
    dispatch(add({ price: '19.99' }), d);
    dispatch(add({ price: '0' }), d);
    expect(calls.cart).toEqual([
      { productId: 'p1', name: 'Mug', price: 19.99 },
      { productId: 'p1', name: 'Mug', price: 0 },
    ]);
  });

  it.each(['abc', '-1', '1e999', '1e3', '', ' 5', '5 ', 'NaN', 'Infinity', '0x10', '1,5', '1'.repeat(30)])('ignores the price %j', (price) => {
    const { deps: d, calls } = deps();
    expect(dispatch(add({ price }), d)).toEqual({ handled: false });
    expect(calls.cart).toEqual([]);
  });

  it('ignores a missing, empty or too long product id or name', () => {
    const { deps: d, calls } = deps();
    const long = 'x'.repeat(201);
    for (const bad of [{ product: '' }, { product: long }, { name: '' }, { name: long }]) {
      expect(dispatch(add(bad as unknown as Record<string, string>), d)).toEqual({ handled: false });
    }
    const { product: _p, ...noProduct } = add();
    const { name: _n, ...noName } = add();
    expect(dispatch(noProduct, d)).toEqual({ handled: false });
    expect(dispatch(noName, d)).toEqual({ handled: false });
    expect(calls.cart).toEqual([]);
  });

  it('accepts a name and an id of exactly 200 characters', () => {
    const { deps: d, calls } = deps();
    dispatch(add({ product: 'p'.repeat(200), name: 'n'.repeat(200) }), d);
    expect(calls.cart).toHaveLength(1);
  });
});

describe('toggleWishlist', () => {
  it('toggles the product id', () => {
    const { deps: d, calls } = deps();
    expect(dispatch({ action: 'toggleWishlist', product: 'p1' }, d)).toEqual({ handled: true, action: 'toggleWishlist' });
    expect(calls.wishlist).toEqual(['p1']);
  });

  it('ignores a missing or too long id', () => {
    const { deps: d, calls } = deps();
    expect(dispatch({ action: 'toggleWishlist' }, d)).toEqual({ handled: false });
    expect(dispatch({ action: 'toggleWishlist', product: 'x'.repeat(201) }, d)).toEqual({ handled: false });
    expect(calls.wishlist).toEqual([]);
  });
});

describe('invoke', () => {
  const invoke = (method: string, target = 'popup') => ({ action: 'invoke', target, method });

  it('toggles, shows and hides the block with that id', () => {
    const popup = { hidden: false };
    const { deps: d } = deps({}, { popup });
    expect(dispatch(invoke('toggle'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(popup.hidden).toBe(true);
    dispatch(invoke('toggle'), d);
    expect(popup.hidden).toBe(false);
    dispatch(invoke('hide'), d);
    expect(popup.hidden).toBe(true);
    dispatch(invoke('hide'), d);
    expect(popup.hidden).toBe(true);
    dispatch(invoke('show'), d);
    expect(popup.hidden).toBe(false);
  });

  it.each(['TOGGLE', 'toString', '__proto__', 'constructor', ''])('ignores the method %j', (method) => {
    const popup = { hidden: false };
    const { deps: d } = deps({}, { popup });
    expect(dispatch(invoke(method), d)).toEqual({ handled: false });
    expect(popup.hidden).toBe(false);
  });

  it.each(['a b', 'a"b', "a'b", 'a.b', '#a', 'a>b', '', '..', 'x'.repeat(65)])('ignores the target %j without looking for it', (target) => {
    let looked = false;
    const { deps: d } = deps({ element: () => ((looked = true), { hidden: false }) });
    expect(dispatch(invoke('toggle', target), d)).toEqual({ handled: false });
    expect(looked).toBe(false);
  });

  it('does nothing when the block is not on the page', () => {
    const { deps: d } = deps();
    expect(dispatch(invoke('toggle', 'gone'), d)).toEqual({ handled: false });
  });
});

describe('everything else', () => {
  it('ignores an action it does not know', () => {
    const { deps: d, calls } = deps();
    for (const action of ['eval', 'ADDTOCART', 'constructor', '__proto__', 'none', '', undefined]) {
      expect(dispatch({ ...add(), action: action as string }, d), String(action)).toEqual({ handled: false });
    }
    expect(calls.cart).toEqual([]);
  });

  it('lets submit through untouched so the form sends itself', () => {
    const { deps: d, calls } = deps();
    expect(dispatch({ action: 'submit' }, d)).toEqual({ handled: true, action: 'submit' });
    expect(calls).toEqual({ cart: [], wishlist: [], steps: [], dialogs: [], slides: [], pages: [] });
  });

  it('does nothing in the editor', () => {
    const popup = { hidden: false };
    const { deps: d, calls } = deps({ editor: true }, { popup });
    dispatch(add(), d);
    dispatch({ action: 'toggleWishlist', product: 'p1' }, d);
    dispatch({ action: 'invoke', target: 'popup', method: 'toggle' }, d);
    expect(calls).toEqual({ cart: [], wishlist: [], steps: [], dialogs: [], slides: [], pages: [] });
    expect(popup.hidden).toBe(false);
  });
});

interface Fake {
  attrs: Record<string, string>;
  parentElement: Fake | null;
  getAttribute(name: string): string | null;
}

const fake = (attrs: Record<string, string>, parent: Fake | null = null): Fake => ({
  attrs,
  parentElement: parent,
  getAttribute: (name) => attrs[name] ?? null,
});

describe('closestAction', () => {
  it('finds the action on an ancestor of the clicked element and reads only the known attributes', () => {
    const button = fake({ 'data-msf-action': 'addToCart', 'data-msf-product': 'p1', 'data-msf-name': 'Mug', 'data-msf-price': '5', 'data-msf-evil': 'x', onclick: 'x()' });
    const inner = fake({}, fake({}, button));
    expect(closestAction(inner)).toEqual({ action: 'addToCart', product: 'p1', name: 'Mug', price: '5' });
  });

  it('prefers the nearest action', () => {
    const outer = fake({ 'data-msf-action': 'submit' });
    const inner = fake({ 'data-msf-action': 'invoke', 'data-msf-target': 'a', 'data-msf-method': 'toggle' }, outer);
    expect(closestAction(inner)?.action).toBe('invoke');
  });

  it('is undefined when nothing on the way up carries an action', () => {
    expect(closestAction(fake({}, fake({})))).toBeUndefined();
    expect(closestAction(null)).toBeUndefined();
  });

  it('names exactly the nine attributes the markup may carry', () => {
    expect(ATTRIBUTE_NAMES).toEqual(['action', 'target', 'method', 'arg', 'product', 'name', 'price', 'quantityfrom', 'image', 'compareat']);
  });
});

describe('invoke stepUp and stepDown', () => {
  const step = (method: string, target = 'qty') => ({ action: 'invoke', target, method });

  it('steps the number field up and down', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(step('stepUp'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(dispatch(step('stepDown'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(calls.steps).toEqual([['qty', 1], ['qty', -1]]);
  });

  it('ignores a target that is not a block id, and does nothing in the editor', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(step('stepUp', 'a b'), d)).toEqual({ handled: false });
    expect(dispatch(step('stepUp', ''), d)).toEqual({ handled: false });
    expect(dispatch(step('stepUp'), { ...d, editor: true })).toEqual({ handled: false });
    expect(calls.steps).toEqual([]);
  });

  it('does not take other method names for a step', () => {
    const { deps: d, calls } = deps();
    for (const method of ['step', 'stepup', 'stepBy', 'value']) expect(dispatch(step(method), d), method).toEqual({ handled: false });
    expect(calls.steps).toEqual([]);
  });
});

describe('invoke on a popup', () => {
  const invoke = (method: string, target = 'popup') => ({ action: 'invoke', target, method });

  it('opens and closes the popup with this id', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(invoke('open'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(dispatch(invoke('close'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(calls.dialogs).toEqual([['popup', 'open'], ['popup', 'close']]);
  });

  it('ignores a target that is not a safe id', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(invoke('open', 'a b'), d)).toEqual({ handled: false });
    expect(dispatch(invoke('open', ''), d)).toEqual({ handled: false });
    expect(calls.dialogs).toEqual([]);
  });

  it('does nothing in the editor', () => {
    const { deps: d, calls } = deps({ editor: true });
    expect(dispatch(invoke('open'), d)).toEqual({ handled: false });
    expect(calls.dialogs).toEqual([]);
  });
});

describe('invoke on a carousel', () => {
  const invoke = (method: string, target = 'gallery') => ({ action: 'invoke', target, method });

  it('moves the carousel with this id to the next or the previous slide', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(invoke('next'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(dispatch(invoke('previous'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(calls.slides).toEqual([['gallery', 'next'], ['gallery', 'previous']]);
  });

  it('ignores an unsafe target and does nothing in the editor', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(invoke('next', 'a b'), d)).toEqual({ handled: false });
    const editor = deps({ editor: true });
    expect(dispatch(invoke('next'), editor.deps)).toEqual({ handled: false });
    expect(calls.slides).toEqual([]);
    expect(editor.calls.slides).toEqual([]);
  });
});

describe('invoke on a list', () => {
  const invoke = (arg: string | undefined, target = 'items') => ({ action: 'invoke', target, method: 'setPage', ...(arg === undefined ? {} : { arg }) });

  it('shows the page of the list with this id', () => {
    const { deps: d, calls } = deps();
    expect(dispatch(invoke('2'), d)).toEqual({ handled: true, action: 'invoke' });
    expect(calls.pages).toEqual([['items', 2]]);
  });

  it('ignores a page that is not a whole number from 1, an unsafe target, and the editor', () => {
    const { deps: d, calls } = deps();
    for (const arg of [undefined, '', '0', '-1', '1.5', 'two', '1e3', '99999999999']) expect(dispatch(invoke(arg), d), String(arg)).toEqual({ handled: false });
    expect(dispatch(invoke('2', 'a b'), d)).toEqual({ handled: false });
    const editor = deps({ editor: true });
    expect(dispatch(invoke('2'), editor.deps)).toEqual({ handled: false });
    expect(calls.pages).toEqual([]);
    expect(editor.calls.pages).toEqual([]);
  });
});

describe('addToCart with a picture and an old price', () => {
  it('passes a safe picture and a valid old price on, for the cart page to show', () => {
    const made = deps();
    dispatch(add({ image: '/media/p1.png', compareat: '120.50' }), made.deps);
    expect(made.calls.cart[0]).toEqual({ productId: 'p1', name: 'Mug', price: 100, imageUrl: '/media/p1.png', compareAtPrice: 120.5 });
  });

  it('leaves out a picture that is not a safe link and an old price that is not a number, and still adds the product', () => {
    const made = deps();
    dispatch(add({ image: 'javascript:alert(1)', compareat: '1e999' }), made.deps);
    expect(made.calls.cart[0]).toEqual({ productId: 'p1', name: 'Mug', price: 100 });
  });
});
