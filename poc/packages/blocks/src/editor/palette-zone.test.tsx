import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ALL_BLOCK_TYPES, SITE_PART_TYPES } from '@msf/block-schema';
import { buildPuckConfig } from '../config';
import { OfferedItem, isOfferedIn, offeredTypes, zoneOfSelection } from './palette-zone';

const node = (type: string, id: string, children?: unknown[]) => ({ type, props: { id, ...(children ? { children } : {}) } });
const CONTENT = [
  node('Stack', 'site-header', [node('SiteHeader', 'hd'), node('Stack', 'promo', [node('Text', 'promo-text')])]),
  node('Stack', 'body', [node('Stack', 'row', [node('Text', 'deep')])]),
  node('Stack', 'site-footer', [node('SiteFooter', 'ft')]),
];

describe('which blocks the palette offers in a zone', () => {
  const base = ALL_BLOCK_TYPES.filter((type) => !(SITE_PART_TYPES as readonly string[]).includes(type));

  it('offers SiteHeader and the base blocks in the header zone, and not SiteFooter', () => {
    const offered = offeredTypes(ALL_BLOCK_TYPES, 'header');
    expect(offered).toContain('SiteHeader');
    expect(offered).not.toContain('SiteFooter');
    for (const type of base) expect(offered, type).toContain(type);
  });

  it('offers SiteFooter and the base blocks in the footer zone, and not SiteHeader', () => {
    const offered = offeredTypes(ALL_BLOCK_TYPES, 'footer');
    expect(offered).toContain('SiteFooter');
    expect(offered).not.toContain('SiteHeader');
    for (const type of base) expect(offered, type).toContain(type);
  });

  it('offers neither on a normal page', () => {
    const offered = offeredTypes(ALL_BLOCK_TYPES, undefined);
    expect(offered).not.toContain('SiteHeader');
    expect(offered).not.toContain('SiteFooter');
    expect(offered).toHaveLength(base.length);
  });

  it('answers per block', () => {
    expect(isOfferedIn('SiteHeader', 'header')).toBe(true);
    expect(isOfferedIn('SiteHeader', 'footer')).toBe(false);
    expect(isOfferedIn('SiteHeader', undefined)).toBe(false);
    expect(isOfferedIn('SiteFooter', 'footer')).toBe(true);
    expect(isOfferedIn('SiteFooter', 'header')).toBe(false);
    expect(isOfferedIn('Text', undefined)).toBe(true);
    expect(isOfferedIn('Unknown', 'header')).toBe(true);
  });
});

describe('the zone of the selected block', () => {
  it('is the header or the footer for the zone itself and for anything inside it, however deep', () => {
    expect(zoneOfSelection(CONTENT, 'site-header')).toBe('header');
    expect(zoneOfSelection(CONTENT, 'hd')).toBe('header');
    expect(zoneOfSelection(CONTENT, 'promo-text')).toBe('header');
    expect(zoneOfSelection(CONTENT, 'ft')).toBe('footer');
    expect(zoneOfSelection(CONTENT, 'site-footer')).toBe('footer');
  });

  it('is none for the body, for nothing selected and for an id that is not on the page', () => {
    expect(zoneOfSelection(CONTENT, 'deep')).toBeUndefined();
    expect(zoneOfSelection(CONTENT, 'body')).toBeUndefined();
    expect(zoneOfSelection(CONTENT, undefined)).toBeUndefined();
    expect(zoneOfSelection(CONTENT, 'nope')).toBeUndefined();
    expect(zoneOfSelection([], 'hd')).toBeUndefined();
  });
});

describe('a tile of the palette', () => {
  it('is drawn when the block is offered in the zone', () => {
    expect(renderToStaticMarkup(<OfferedItem name="SiteHeader" zone="header">tile</OfferedItem>)).toBe('tile');
  });

  it('is replaced by a marker that hides its card when it is not offered', () => {
    const html = renderToStaticMarkup(<OfferedItem name="SiteHeader" zone={undefined}>tile</OfferedItem>);
    expect(html).not.toContain('tile');
    expect(html).toContain('data-msf-not-offered');
  });
});

describe('the palette categories', () => {
  type Cats = Record<string, { components?: string[]; visible?: boolean }>;
  const cats = (buildPuckConfig({ editor: true }).categories ?? {}) as Cats;

  it('lists the ready header and footer with the layout blocks, and has no hidden category for them', () => {
    expect(cats.layout!.components).toEqual(expect.arrayContaining(['SiteHeader', 'SiteFooter']));
    expect(cats.layout!.visible).not.toBe(false);
    expect(cats.siteParts).toBeUndefined();
  });
});
