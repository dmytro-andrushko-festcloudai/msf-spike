import { describe, expect, it } from 'vitest';
import type { PageNode } from '@msf/block-schema';
import { applyClick, blockChoices, clickOf, optionIdOf, optionsFor, popupChoices, carouselChoices, quantityChoices } from './on-click';

const node = (type: string, props: Record<string, unknown>, children?: PageNode[]): PageNode =>
  ({ type, props: { ...props, ...(children ? { children } : {}) } }) as PageNode;

const page = (...extra: PageNode[]): PageNode[] => [
  node('Stack', { id: 'hero', displayName: 'Hero banner' }, [node('Button', { id: 'cta', label: 'Go' }), node('Text', { id: 'copy', text: 'Hi' })]),
  node('Stack', { id: 'popup', displayName: 'Subscribe popup' }, []),
  node('Stack', { id: 'plain' }, []),
  ...extra,
];

const ids = (options: { id: string }[]) => options.map((o) => o.id);
const FORBIDDEN = /\b(href|invoke|target|method|arg|action|url)\b/i;

describe('blockChoices', () => {
  it('lists the named blocks of the page, without the block being edited', () => {
    expect(blockChoices(page(), 'cta')).toEqual([
      { id: 'hero', label: 'Hero banner' },
      { id: 'popup', label: 'Subscribe popup' },
    ]);
    expect(blockChoices(page(), 'popup')).toEqual([{ id: 'hero', label: 'Hero banner' }]);
  });

  it('ignores a name that is blank', () => {
    expect(blockChoices([node('Stack', { id: 'a', displayName: '  ' }, [])], 'x')).toEqual([]);
  });
});

describe('popupChoices', () => {
  const popups = page(node('Modal', { id: 'sub', displayName: 'Subscribe', label: 'Newsletter' }, []), node('Modal', { id: 'help', label: 'Help' }, []), node('Modal', { id: 'bare' }, []));

  it('lists the popups of the page by their name, then by their label, then as Popup', () => {
    expect(popupChoices(popups)).toEqual([
      { id: 'sub', label: 'Subscribe' },
      { id: 'help', label: 'Help' },
      { id: 'bare', label: 'Popup' },
    ]);
  });

  it('is empty when the page has no popup', () => {
    expect(popupChoices(page())).toEqual([]);
  });
});

describe('carouselChoices', () => {
  it('lists the carousels of the page by name, then as Carousel', () => {
    const tree = page(node('Carousel', { id: 'a', displayName: 'Offers' }, []), node('Carousel', { id: 'b' }, []));
    expect(carouselChoices(tree)).toEqual([
      { id: 'a', label: 'Offers' },
      { id: 'b', label: 'Carousel' },
    ]);
    expect(carouselChoices(page())).toEqual([]);
  });
});

describe('quantityChoices', () => {
  it('lists the number fields of the page by name, then by label, and no other block', () => {
    const tree = page(
      node('Input', { id: 'a', type: 'number', displayName: 'How many' }, []),
      node('Input', { id: 'b', type: 'number', label: 'Pieces' }, []),
      node('Input', { id: 'c', type: 'number' }, []),
      node('Input', { id: 'd', type: 'text', label: 'Name' }, []),
      node('Stack', { id: 'e' }, []),
    );
    expect(quantityChoices(tree)).toEqual([
      { id: 'a', label: 'How many' },
      { id: 'b', label: 'Pieces' },
      { id: 'c', label: 'Number field' },
    ]);
    expect(quantityChoices(page())).toEqual([]);
  });

  it('leaves out a number field that sits inside a repeated block', () => {
    const tree = page(node('List', { id: 'lst' }, [node('Input', { id: 'in-list', type: 'number', label: 'Pieces' }, [])]));
    expect(quantityChoices(tree)).toEqual([]);
  });
});

describe('add to cart with a quantity field', () => {
  it('writes the field into the click and reads it back', () => {
    expect(clickOf('addToCart', { quantityFrom: 'qty' })).toEqual({ kind: 'addToCart', quantityFrom: 'qty' });
    expect(clickOf('addToCart', {})).toEqual({ kind: 'addToCart' });
    expect(clickOf('addToCart', { quantityFrom: '' })).toEqual({ kind: 'addToCart' });
    expect(applyClick({ label: 'Buy', action: 'addToCart', quantityFrom: 'old' }, { kind: 'link', href: '/a', newTab: false })).toEqual({ label: 'Buy', href: '/a' });
  });
});

describe('optionsFor', () => {
  it('offers only what fits a button on a page that is not about a product', () => {
    expect(ids(optionsFor(page(), 'cta', false))).toEqual(['none', 'link', 'scroll', 'show', 'hide', 'toggle', 'open', 'close', 'next', 'previous']);
  });

  it('offers add to cart and add to wishlist only with a product, and only to a button or an image', () => {
    expect(ids(optionsFor(page(node('Image', { id: 'img', src: '/a.png', alt: '' })), 'img', true))).toEqual([
      'none', 'link', 'scroll', 'show', 'hide', 'toggle', 'open', 'close', 'next', 'previous', 'addToCart', 'toggleWishlist',
    ]);
    expect(ids(optionsFor(page(), 'cta', true))).toContain('addToCart');
    expect(ids(optionsFor(page(), 'hero', true))).not.toContain('addToCart');
    expect(ids(optionsFor(page(), 'hero', true))).not.toContain('toggleWishlist');
    expect(ids(optionsFor(page(), 'cta', false))).not.toContain('toggleWishlist');
  });

  it('offers to send the form only to a button inside a form', () => {
    const inBox = page(node('Stack', { id: 'f' }, [node('Button', { id: 'send', label: 'Send' })]));
    expect(ids(optionsFor(inBox, 'send', false))).not.toContain('submit');
    expect(ids(optionsFor(inBox, 'cta', false))).not.toContain('submit');
    const inForm = page(node('Form', { id: 'form' }, [node('Stack', { id: 'row' }, [node('Button', { id: 'send', label: 'Send' }), node('Image', { id: 'pic', src: '/a.png', alt: '' })])]));
    expect(ids(optionsFor(inForm, 'send', false))).toContain('submit');
    expect(ids(optionsFor(inForm, 'pic', false))).not.toContain('submit');
  });

  it('switches off the choices that need a named block, and says what to do', () => {
    const unnamed = [node('Stack', { id: 'a' }, [node('Button', { id: 'b', label: 'Go' })])];
    const options = optionsFor(unnamed, 'b', false);
    for (const id of ['scroll', 'show', 'hide', 'toggle']) {
      const option = options.find((o) => o.id === id)!;
      expect(option.disabled, id).toBe(true);
      expect(option.hint).toBe('This page has no named blocks yet: give a block a name first');
    }
    expect(options.find((o) => o.id === 'link')!.disabled).toBeUndefined();
  });

  it('switches off opening and closing a popup until the page has one, and says what to do', () => {
    for (const id of ['open', 'close']) {
      const option = optionsFor(page(), 'cta', false).find((o) => o.id === id)!;
      expect(option.disabled, id).toBe(true);
      expect(option.hint).toBe('Add a popup to this page first');
      const enabled = optionsFor(page(node('Modal', { id: 'm' }, [])), 'cta', false).find((o) => o.id === id)!;
      expect(enabled.disabled, id).toBeUndefined();
    }
  });

  it('switches off the slide choices until the page has a carousel, and says what to do', () => {
    for (const id of ['next', 'previous']) {
      const option = optionsFor(page(), 'cta', false).find((o) => o.id === id)!;
      expect(option.disabled, id).toBe(true);
      expect(option.hint).toBe('Add a carousel to this page first');
      expect(optionsFor(page(node('Carousel', { id: 'c' }, [])), 'cta', false).find((o) => o.id === id)!.disabled).toBeUndefined();
    }
  });

  it('never uses a technical word in a label or a hint', () => {
    const inBox = page(node('Stack', { id: 'f' }, [node('Button', { id: 'send', label: 'Send' })]));
    for (const options of [optionsFor(inBox, 'send', true), optionsFor([node('Button', { id: 'b', label: 'x' })], 'b', true)]) {
      for (const o of options) expect(`${o.label} ${o.hint ?? ''}`, o.id).not.toMatch(FORBIDDEN);
    }
  });
});

describe('optionIdOf and clickOf', () => {
  it('name each kind of click', () => {
    expect(optionIdOf({ kind: 'none' })).toBe('none');
    expect(optionIdOf({ kind: 'link', href: '/a', newTab: false })).toBe('link');
    expect(optionIdOf({ kind: 'scroll', id: 'x' })).toBe('scroll');
    expect(optionIdOf({ kind: 'invoke', target: 'x', method: 'toggle' })).toBe('toggle');
    expect(optionIdOf({ kind: 'invoke', target: 'x', method: 'show' })).toBe('show');
    expect(optionIdOf({ kind: 'invoke', target: 'x', method: 'open' })).toBe('open');
    expect(optionIdOf({ kind: 'invoke', target: 'x', method: 'close' })).toBe('close');
    expect(optionIdOf({ kind: 'invoke', target: 'x', method: 'next' })).toBe('next');
    expect(optionIdOf({ kind: 'invoke', target: 'x', method: 'previous' })).toBe('previous');
    expect(optionIdOf({ kind: 'addToCart' })).toBe('addToCart');
  });

  it('build a click once its details are there, and nothing before', () => {
    expect(clickOf('none', {})).toEqual({ kind: 'none' });
    expect(clickOf('link', { href: '/a', newTab: true })).toEqual({ kind: 'link', href: '/a', newTab: true });
    expect(clickOf('link', { href: '' })).toBeUndefined();
    expect(clickOf('scroll', { block: 'hero' })).toEqual({ kind: 'scroll', id: 'hero' });
    expect(clickOf('scroll', { block: '' })).toBeUndefined();
    expect(clickOf('hide', { block: 'popup' })).toEqual({ kind: 'invoke', target: 'popup', method: 'hide' });
    expect(clickOf('open', { block: 'sub' })).toEqual({ kind: 'invoke', target: 'sub', method: 'open' });
    expect(clickOf('close', { block: '' })).toBeUndefined();
    expect(clickOf('next', { block: 'c' })).toEqual({ kind: 'invoke', target: 'c', method: 'next' });
    expect(clickOf('toggleWishlist', {})).toEqual({ kind: 'toggleWishlist' });
  });
});

describe('applyClick', () => {
  it('replaces the previous choice completely', () => {
    const before = { id: 'b', label: 'Go', ariaLabel: 'Go on', action: 'invoke', target: 'popup', method: 'toggle', arg: 'x', href: '/old', newTab: true };
    expect(applyClick(before, { kind: 'addToCart' })).toEqual({ id: 'b', label: 'Go', ariaLabel: 'Go on', action: 'addToCart' });
    expect(applyClick(before, { kind: 'link', href: '/new', newTab: false })).toEqual({ id: 'b', label: 'Go', ariaLabel: 'Go on', href: '/new' });
    expect(applyClick(before, { kind: 'none' })).toEqual({ id: 'b', label: 'Go', ariaLabel: 'Go on' });
  });

  it('does not touch what is not part of the choice', () => {
    expect(applyClick({ id: 'b', padding: '8px', adaptive: { mobile: { padding: '4px' } } }, { kind: 'scroll', id: 'hero' })).toEqual({
      id: 'b',
      padding: '8px',
      adaptive: { mobile: { padding: '4px' } },
      href: '#hero',
    });
  });
});
