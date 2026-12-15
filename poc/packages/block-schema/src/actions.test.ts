import { describe, expect, it } from 'vitest';
import {
  ACTION_NAMES,
  GENERAL_METHODS,
  actionProps,
  actionRegistry,
  clickIssues,
  linkProps,
  onClickOf,
  propsOfOnClick,
  type OnClick,
} from './actions';
import { AnchorHref, isSafeHrefValue } from './href';

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

describe('anchor links', () => {
  it.each(['#hero', '#a-b_C1', '#' + 'a'.repeat(64)])('accepts %s', (href) => {
    expect(ok(AnchorHref, href)).toBe(true);
    expect(isSafeHrefValue(href)).toBe(true);
  });

  it.each(['#', '# hero', '#hero?x=1', '#a b', '#"x"', '#' + 'a'.repeat(65), '#hero#2', '#<b>'])('refuses %s', (href) => {
    expect(ok(AnchorHref, href)).toBe(false);
    expect(isSafeHrefValue(href)).toBe(false);
  });

  it('linkProps takes a page link, an https link or an anchor, and refuses script links', () => {
    for (const href of ['/catalog', 'https://example.com/a', '#hero']) expect(ok(linkProps.href, href)).toBe(true);
    for (const href of ['javascript:alert(1)', '//evil.com', 'data:text/html,x', 'http://example.com']) {
      expect(ok(linkProps.href, href), href).toBe(false);
    }
    expect(ok(linkProps.newTab, true)).toBe(true);
    expect(ok(linkProps.newTab, 'yes')).toBe(false);
  });
});

describe('the action fields', () => {
  it('know a closed list of actions', () => {
    expect(ACTION_NAMES).toEqual(['none', 'addToCart', 'toggleWishlist', 'invoke', 'submit']);
    expect(GENERAL_METHODS).toEqual(['show', 'hide', 'toggle']);
    expect(Object.keys(actionRegistry)).toEqual([...ACTION_NAMES]);
    for (const name of ACTION_NAMES) expect(actionRegistry[name].needsProduct).toBe(name === 'addToCart' || name === 'toggleWishlist');
  });

  it('refuse an action that is not in the list', () => {
    for (const name of ACTION_NAMES) expect(ok(actionProps.action, name)).toBe(true);
    for (const name of ['eval', 'ADDTOCART', '', 'run()']) expect(ok(actionProps.action, name), name).toBe(false);
  });

  it('refuse a target or a method that is not a plain name', () => {
    expect(ok(actionProps.target, 'hero')).toBe(true);
    for (const target of ['a b', 'a"b', 'a.b', '#hero', '']) expect(ok(actionProps.target, target), target).toBe(false);
    expect(ok(actionProps.method, 'toggle')).toBe(true);
    for (const method of ['to gle', 'x()', '1a', 'a'.repeat(31)]) expect(ok(actionProps.method, method), method).toBe(false);
    expect(ok(actionProps.arg, 'a'.repeat(200))).toBe(true);
    expect(ok(actionProps.arg, 'a'.repeat(201))).toBe(false);
  });

  it('check the parameters of each action with the action own schema', () => {
    expect(ok(actionRegistry.invoke.params, { target: 'hero', method: 'toggle' })).toBe(true);
    expect(ok(actionRegistry.invoke.params, { target: 'hero' })).toBe(false);
    expect(ok(actionRegistry.addToCart.params, {})).toBe(true);
    expect(ok(actionRegistry.addToCart.params, { target: 'hero' })).toBe(false);
  });
});

describe('clickIssues', () => {
  it('is silent for a click that has one meaning', () => {
    expect(clickIssues({})).toEqual([]);
    expect(clickIssues({ href: '/catalog', newTab: true })).toEqual([]);
    expect(clickIssues({ action: 'none', href: '/catalog' })).toEqual([]);
    expect(clickIssues({ action: 'addToCart' })).toEqual([]);
    expect(clickIssues({ action: 'invoke', target: 'hero', method: 'toggle' })).toEqual([]);
  });

  it('refuses a link together with an action, next to the action', () => {
    expect(clickIssues({ href: '/catalog', action: 'addToCart' })).toEqual([
      { field: 'action', message: 'Choose either a link or an action' },
    ]);
  });

  it('refuses invoke without a target or a method', () => {
    expect(clickIssues({ action: 'invoke', method: 'toggle' })).toEqual([{ field: 'target', message: 'Choose which block to control' }]);
    expect(clickIssues({ action: 'invoke', target: 'hero' })).toEqual([{ field: 'method', message: 'Choose what the block should do' }]);
  });

  it('refuses fields that belong to another action', () => {
    expect(clickIssues({ action: 'addToCart', target: 'hero' })).toEqual([
      { field: 'target', message: 'This choice is only used when controlling another block' },
    ]);
  });
});

describe('onClickOf and propsOfOnClick', () => {
  const cases: [string, Record<string, unknown>, OnClick][] = [
    ['nothing', {}, { kind: 'none' }],
    ['action none', { action: 'none' }, { kind: 'none' }],
    ['a page link', { href: '/catalog' }, { kind: 'link', href: '/catalog', newTab: false }],
    ['a link in a new tab', { href: 'https://example.com', newTab: true }, { kind: 'link', href: 'https://example.com', newTab: true }],
    ['a scroll to a block', { href: '#hero' }, { kind: 'scroll', id: 'hero' }],
    ['show a block', { action: 'invoke', target: 'popup', method: 'show' }, { kind: 'invoke', target: 'popup', method: 'show' }],
    ['a method with an argument', { action: 'invoke', target: 'popup', method: 'open', arg: 'x' }, { kind: 'invoke', target: 'popup', method: 'open', arg: 'x' }],
    ['add to cart', { action: 'addToCart' }, { kind: 'addToCart' }],
    ['add to cart with a quantity field', { action: 'addToCart', quantityFrom: 'qty' }, { kind: 'addToCart', quantityFrom: 'qty' }],
    ['wishlist', { action: 'toggleWishlist' }, { kind: 'toggleWishlist' }],
    ['submit', { action: 'submit' }, { kind: 'submit' }],
  ];

  it.each(cases)('reads %s', (_name, props, click) => {
    expect(onClickOf(props)).toEqual(click);
  });

  it.each(cases)('writes %s back so that it reads the same', (_name, _props, click) => {
    expect(onClickOf(propsOfOnClick(click))).toEqual(click);
  });

  it('writes only the fields of the choice', () => {
    expect(propsOfOnClick({ kind: 'none' })).toEqual({});
    expect(propsOfOnClick({ kind: 'link', href: '/a', newTab: false })).toEqual({ href: '/a' });
    expect(propsOfOnClick({ kind: 'link', href: '/a', newTab: true })).toEqual({ href: '/a', newTab: true });
    expect(propsOfOnClick({ kind: 'scroll', id: 'hero' })).toEqual({ href: '#hero' });
    expect(propsOfOnClick({ kind: 'addToCart' })).toEqual({ action: 'addToCart' });
    expect(propsOfOnClick({ kind: 'addToCart', quantityFrom: 'qty' })).toEqual({ action: 'addToCart', quantityFrom: 'qty' });
  });

  it('ignores newTab without a link and does not keep it', () => {
    expect(onClickOf({ newTab: true })).toEqual({ kind: 'none' });
    expect(onClickOf({ action: 'addToCart', newTab: true })).toEqual({ kind: 'addToCart' });
  });

  it('does not let a stored link win over an action: the action is the choice', () => {
    expect(onClickOf({ href: '/a', action: 'addToCart' })).toEqual({ kind: 'addToCart' });
  });
});
