import { describe, expect, it } from 'vitest';
import { primitiveDefinitions } from './primitives';
import { ICON_NAMES } from './icons';

const parse = (type: 'Divider' | 'Badge' | 'Link' | 'Icon', props: unknown) => primitiveDefinitions[type].schema.safeParse(props);
const valid = (type: 'Divider' | 'Badge' | 'Link' | 'Icon', props: unknown) => parse(type, props).success;
const message = (type: 'Divider' | 'Badge' | 'Link' | 'Icon', props: unknown) => {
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
