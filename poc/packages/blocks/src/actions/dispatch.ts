import { GENERAL_METHODS, isAction, isSafeHrefValue, type ActionName } from '@msf/block-schema';

/** The only attributes the dispatcher reads; the markup is written by the server but the page may be tampered with. */
export const ATTRIBUTE_NAMES = ['action', 'target', 'method', 'arg', 'product', 'name', 'price', 'quantityfrom', 'image', 'compareat'] as const;
type AttributeName = (typeof ATTRIBUTE_NAMES)[number];
export type ActionAttributes = Partial<Record<AttributeName, string>>;

export type DispatchResult = { handled: false } | { handled: true; action: ActionName };

export interface DispatchDeps {
  editor?: boolean;
  /** Puts `quantity` of the product in the cart, a whole number from 1 to 99. */
  addToCart(item: { productId: string; name: string; price: number; imageUrl?: string; compareAtPrice?: number }, quantity: number): void;
  /** What the number field of the block with this id holds, as written; null when there is no such field. */
  quantityOf(id: string): string | null;
  toggleWishlist(productId: string): void;
  /** The block with this id, or null; only its `hidden` flag is ever touched. */
  element(id: string): { hidden: boolean } | null;
  /** Steps the number field of the block with this id by one step; nothing happens when it has none. */
  stepNumber(id: string, direction: 1 | -1): void;
  /** Opens or closes the popup with this id; nothing happens when the block is not a popup. */
  dialog(id: string, change: 'open' | 'close'): void;
  /** Moves the carousel with this id one slide; nothing happens when the block is not a carousel. */
  slide(id: string, direction: 'next' | 'previous'): void;
  /** Shows this page of the list with this id; nothing happens when the block is not a list or has no such page. */
  page(id: string, page: number): void;
}

const MAX_TEXT = 200;
const TARGET = /^[A-Za-z0-9_-]{1,64}$/;
const PAGE = /^[1-9]\d{0,5}$/;
const QUANTITY = /^[1-9]\d?$/;
const PRICE = /^\d{1,12}(?:\.\d{1,4})?$/;

const text = (value: string | undefined): string | undefined =>
  value !== undefined && value.length >= 1 && value.length <= MAX_TEXT ? value : undefined;

const NOT_HANDLED: DispatchResult = { handled: false };
const done = (action: ActionName): DispatchResult => ({ handled: true, action });

export function dispatch(attrs: ActionAttributes, deps: DispatchDeps): DispatchResult {
  if (deps.editor) return NOT_HANDLED;
  const action = attrs.action;
  if (!isAction(action)) return NOT_HANDLED;

  switch (action) {
    case 'addToCart': {
      const productId = text(attrs.product);
      const name = text(attrs.name);
      const price = attrs.price !== undefined && PRICE.test(attrs.price) ? Number(attrs.price) : undefined;
      if (productId === undefined || name === undefined || price === undefined) return NOT_HANDLED;
      const from = attrs.quantityfrom;
      const raw = from !== undefined && TARGET.test(from) ? deps.quantityOf(from) : null;
      const imageUrl = isSafeHrefValue(attrs.image) ? attrs.image : undefined;
      const compareAtPrice = attrs.compareat !== undefined && PRICE.test(attrs.compareat) ? Number(attrs.compareat) : undefined;
      deps.addToCart(
        { productId, name, price, ...(imageUrl === undefined ? {} : { imageUrl }), ...(compareAtPrice === undefined ? {} : { compareAtPrice }) },
        raw !== null && QUANTITY.test(raw) ? Number(raw) : 1,
      );
      return done(action);
    }
    case 'toggleWishlist': {
      const productId = text(attrs.product);
      if (productId === undefined) return NOT_HANDLED;
      deps.toggleWishlist(productId);
      return done(action);
    }
    case 'invoke': {
      const { target, method } = attrs;
      if (target === undefined || !TARGET.test(target)) return NOT_HANDLED;
      if (method === 'stepUp' || method === 'stepDown') {
        deps.stepNumber(target, method === 'stepUp' ? 1 : -1);
        return done(action);
      }
      if (method === 'open' || method === 'close') {
        deps.dialog(target, method);
        return done(action);
      }
      if (method === 'next' || method === 'previous') {
        deps.slide(target, method);
        return done(action);
      }
      if (method === 'setPage') {
        const page = attrs.arg !== undefined && PAGE.test(attrs.arg) ? Number(attrs.arg) : undefined;
        if (page === undefined) return NOT_HANDLED;
        deps.page(target, page);
        return done(action);
      }
      if (!(GENERAL_METHODS as readonly (string | undefined)[]).includes(method)) return NOT_HANDLED;
      const element = deps.element(target);
      if (!element) return NOT_HANDLED;
      element.hidden = method === 'toggle' ? !element.hidden : method === 'hide';
      return done(action);
    }
    case 'submit':
      return done(action);
    case 'none':
      return NOT_HANDLED;
  }
}

interface Source {
  getAttribute(name: string): string | null;
  parentElement: Source | null;
}

const MAX_CLIMB = 100;

/** The action attributes of the nearest element, from the clicked one upwards, that has an action. */
export function closestAction(from: Source | null): ActionAttributes | undefined {
  let el = from;
  for (let steps = 0; el && steps < MAX_CLIMB; steps++, el = el.parentElement) {
    if (el.getAttribute('data-msf-action') === null) continue;
    const attrs: ActionAttributes = {};
    for (const name of ATTRIBUTE_NAMES) {
      const value = el.getAttribute(`data-msf-${name}`);
      if (value !== null) attrs[name] = value;
    }
    return attrs;
  }
  return undefined;
}
