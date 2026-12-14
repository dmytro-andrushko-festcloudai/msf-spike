import { describe, expect, it } from 'vitest';
import { primitiveDefinitions } from './primitives';
import { ICON_NAMES } from './icons';

type T = 'Divider' | 'Badge' | 'Link' | 'Icon' | 'Breadcrumbs' | 'Iframe';
const parse = (type: T, props: unknown) => primitiveDefinitions[type].schema.safeParse(props);
const valid = (type: T, props: unknown) => parse(type, props).success;
const message = (type: T, props: unknown) => {
  const r = parse(type, props);
  return r.success ? undefined : r.error.issues[0]!.message;
};

describe('Divider', () => {
  it('works with no props and takes both directions', () => {
    expect(valid('Divider', {})).toBe(true);
    expect(valid('Divider', { orientation: 'vertical' })).toBe(true);
    expect(valid('Divider', { orientation: 'diagonal' })).toBe(false);
  });
  it('limits the thickness to a plain size and the colour to the theme or a hex value', () => {
    expect(valid('Divider', { thickness: '10px' })).toBe(true);
    expect(valid('Divider', { thickness: '1e9px' })).toBe(false);
    expect(valid('Divider', { thickness: 'calc(1px)' })).toBe(false);
    expect(valid('Divider', { lineColor: 'var(--color-text)' })).toBe(true);
    expect(valid('Divider', { lineColor: 'red' })).toBe(false);
  });
});

describe('Badge', () => {
  it('needs a text of 1 to 40 characters', () => {
    expect(valid('Badge', { text: 'New' })).toBe(true);
    expect(valid('Badge', { text: '' })).toBe(false);
    expect(valid('Badge', { text: 'a'.repeat(40) })).toBe(true);
    expect(valid('Badge', { text: 'a'.repeat(41) })).toBe(false);
  });
  it('takes two sizes, a dot and colours', () => {
    expect(valid('Badge', { text: 'x', size: 'sm', dot: true, bgColor: '#fff', color: '#000' })).toBe(true);
    expect(valid('Badge', { text: 'x', size: 'lg' })).toBe(false);
  });
  it('takes a product source from a closed list', () => {
    expect(valid('Badge', { text: 'x', source: 'product.discount' })).toBe(true);
    expect(valid('Badge', { text: 'x', source: 'product.stockStatus' })).toBe(true);
    expect(valid('Badge', { text: 'x', source: 'product.category' })).toBe(false);
  });
});

describe('Link', () => {
  it('needs a text of 1 to 200 characters', () => {
    expect(valid('Link', { text: 'More' })).toBe(true);
    expect(valid('Link', { text: '' })).toBe(false);
    expect(valid('Link', { text: 'a'.repeat(201) })).toBe(false);
  });
  it('takes a page link, an anchor and an action, never a script URL', () => {
    expect(valid('Link', { text: 'x', href: '/about', newTab: true })).toBe(true);
    expect(valid('Link', { text: 'x', href: '#hero' })).toBe(true);
    expect(valid('Link', { text: 'x', action: 'invoke', target: 'popup', method: 'show' })).toBe(true);
    expect(valid('Link', { text: 'x', href: 'javascript:alert(1)' })).toBe(false);
    expect(valid('Link', { text: 'x', href: 'data:text/html,x' })).toBe(false);
  });
});

describe('Icon', () => {
  it('lists exactly the ten icons of the palette', () => {
    expect([...ICON_NAMES]).toEqual(['cart', 'user', 'heart', 'menu', 'mail', 'phone', 'instagram', 'tiktok', 'facebook', 'linkedin']);
  });
  it.each(ICON_NAMES)('accepts %s', (icon) => {
    expect(valid('Icon', { icon })).toBe(true);
  });
  it.each(['skull', '<svg onload=x>', 'cart"', '', 'javascript:alert(1)', 'Cart'])('rejects %j with a plain message', (icon) => {
    expect(message('Icon', { icon })).toBe('Choose an icon from the list');
  });
  it('takes a size, a colour, a label and a link', () => {
    expect(valid('Icon', { icon: 'cart', iconSize: '32px', iconColor: 'var(--color-primary-default)', ariaLabel: 'Cart', href: '/cart' })).toBe(true);
    expect(valid('Icon', { icon: 'cart', iconSize: '32' })).toBe(false);
  });
  it('has no way to pass SVG', () => {
    expect(valid('Icon', { icon: 'cart', svg: '<svg/>' })).toBe(false);
    expect(valid('Icon', { icon: 'cart', src: 'https://x/y.svg' })).toBe(false);
  });
});

describe('Breadcrumbs', () => {
  const step = (label: string, href?: string) => ({ label, ...(href ? { href } : {}) });
  const steps = (n: number) => Array.from({ length: n }, (_, i) => step(`Step ${i}`));

  it('takes from 1 to 8 steps and says so otherwise', () => {
    expect(valid('Breadcrumbs', { items: steps(1) })).toBe(true);
    expect(valid('Breadcrumbs', { items: steps(8) })).toBe(true);
    expect(message('Breadcrumbs', { items: steps(9) })).toBe('Add from 1 to 8 steps');
    expect(message('Breadcrumbs', { items: [] })).toBe('Add from 1 to 8 steps');
    expect(message('Breadcrumbs', { items: steps(500) })).toBe('Add from 1 to 8 steps');
  });
  it('limits the label of a step to 1 to 80 characters', () => {
    expect(valid('Breadcrumbs', { items: [step('a'.repeat(80))] })).toBe(true);
    expect(valid('Breadcrumbs', { items: [step('a'.repeat(81))] })).toBe(false);
    expect(valid('Breadcrumbs', { items: [step('')] })).toBe(false);
  });
  it('takes a page, https or anchor link in a step and refuses anything else', () => {
    for (const href of ['/catalog', 'https://example.com/a', '#hero']) expect(valid('Breadcrumbs', { items: [step('A', href)] }), href).toBe(true);
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', 'http://example.com']) {
      expect(valid('Breadcrumbs', { items: [step('A', href)] }), href).toBe(false);
    }
  });
  it('refuses unknown keys in a step', () => {
    expect(valid('Breadcrumbs', { items: [{ label: 'A', onclick: 'x' }] })).toBe(false);
  });
  it('takes a separator from the list and a collapse point from 2 to 8', () => {
    expect(valid('Breadcrumbs', { items: steps(3), separator: 'slash' })).toBe(true);
    expect(valid('Breadcrumbs', { items: steps(3), separator: '>' })).toBe(false);
    for (const collapseAfter of [2, 8]) expect(valid('Breadcrumbs', { items: steps(3), collapseAfter })).toBe(true);
    for (const collapseAfter of [1, 9, 2.5, '3']) expect(valid('Breadcrumbs', { items: steps(3), collapseAfter })).toBe(false);
  });
  it('takes the product trail as its only source', () => {
    expect(valid('Breadcrumbs', { items: steps(1), source: 'product.trail' })).toBe(true);
    expect(valid('Breadcrumbs', { items: steps(1), source: 'product.category' })).toBe(false);
  });
});

describe('Iframe', () => {
  const MAP = 'https://www.google.com/maps/embed?pb=x';
  it('needs an allowed address and a title of 1 to 120 characters', () => {
    expect(valid('Iframe', { url: MAP, title: 'Our shop' })).toBe(true);
    expect(valid('Iframe', { url: MAP, title: '' })).toBe(false);
    expect(valid('Iframe', { url: MAP, title: 'a'.repeat(121) })).toBe(false);
    expect(valid('Iframe', { url: MAP })).toBe(false);
  });
  it('refuses a site that is not on the list with a plain message', () => {
    expect(message('Iframe', { url: 'https://evil.com/x', title: 'x' })).toBe('This site cannot be embedded. Use a link from Google Maps, YouTube or Vimeo');
    expect(valid('Iframe', { url: 'javascript:alert(1)', title: 'x' })).toBe(false);
  });
  it('has no way to loosen the frame', () => {
    for (const extra of [{ sandbox: 'allow-top-navigation' }, { allow: 'camera' }, { srcDoc: '<script>' }]) {
      expect(valid('Iframe', { url: MAP, title: 'x', ...extra })).toBe(false);
    }
  });
});
