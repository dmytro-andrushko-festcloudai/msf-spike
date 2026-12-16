import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ALL_BLOCK_TYPES, SITE_PART_TYPES } from '@msf/block-schema';
import { buildPuckConfig } from '../config';
import { OfferedItem, PaletteNote, blockNotices, isOfferedIn, noteFor, offeredTypes, paletteKey, paletteState, stateOfKey, zoneOfSelection } from './palette-zone';

const AS: Record<string, string> = { 'site-header': 'header', 'site-footer': 'footer' };
const node = (type: string, id: string, children?: unknown[]) => ({ type, props: { id, ...(AS[id] ? { as: AS[id] } : {}), ...(children ? { children } : {}) } });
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

describe('the zone of a block inside any slot of the zone', () => {
  const content = [
    node('Stack', 'site-header', [
      { type: 'Modal', props: { id: 'modal', body: [node('Text', 'in-modal')], children: [node('Text', 'in-children')] } },
      { type: 'Accordion', props: { id: 'acc', items: [{ question: 'q', answer: 'a' }], panels: [[node('Text', 'in-panel')]] } },
    ]),
    node('Stack', 'body', []),
  ];

  it('is the zone for a block in a slot that is not called children', () => {
    expect(zoneOfSelection(content, 'in-modal')).toBe('header');
    expect(zoneOfSelection(content, 'in-children')).toBe('header');
    expect(zoneOfSelection(content, 'in-panel')).toBe('header');
    expect(zoneOfSelection(content, 'body')).toBeUndefined();
  });
});

describe('what the Add panel knows about the selection', () => {
  it('offers the block of a zone that has none, and says why it does not when the zone has it', () => {
    const empty = [node('Stack', 'site-header', [node('Text', 'promo')]), node('Stack', 'site-footer', [])];
    expect(paletteState(empty, 'promo')).toEqual({ zone: 'header', hasReady: false });
    expect(isOfferedIn('SiteHeader', 'header', false)).toBe(true);
    const full = [node('Stack', 'site-header', [node('SiteHeader', 'hd')]), node('Stack', 'site-footer', [node('SiteFooter', 'ft')])];
    expect(paletteState(full, 'hd')).toEqual({ zone: 'header', hasReady: true });
    expect(paletteState(full, 'ft')).toEqual({ zone: 'footer', hasReady: true });
    expect(isOfferedIn('SiteHeader', 'header', true)).toBe(false);
    expect(isOfferedIn('SiteFooter', 'footer', true)).toBe(false);
    expect(isOfferedIn('Text', 'header', true)).toBe(true);
  });

  it('sees a ready block in a nested place of the zone, such as a Stack inside it', () => {
    const nested = [node('Stack', 'site-header', [node('Stack', 'row', [node('SiteHeader', 'hd')])])];
    expect(paletteState(nested, 'row').hasReady).toBe(true);
  });

  it('writes a plain note: nothing selected, a zone that has its block, and nothing when the block can be added', () => {
    expect(noteFor({ zone: undefined, hasReady: false })).toBe('To add a ready header or footer, select the header or footer area first');
    expect(noteFor({ zone: 'header', hasReady: true })).toBe('This area already has a header. Delete it first to add another one');
    expect(noteFor({ zone: 'footer', hasReady: true })).toBe('This area already has a footer. Delete it first to add another one');
    expect(noteFor({ zone: 'header', hasReady: false })).toBeUndefined();
    expect(renderToStaticMarkup(<PaletteNote state={{ zone: undefined, hasReady: false }} />)).toContain('select the header or footer area first');
    expect(renderToStaticMarkup(<PaletteNote state={{ zone: 'footer', hasReady: false }} />)).toBe('');
  });
});

describe('the placement problems shown next to the block', () => {
  const issueContent = [
    node('Stack', 'site-header', [node('SiteFooter', 'wrong'), node('SiteHeader', 'one'), node('Stack', 'row', [node('SiteHeader', 'two')])]),
    node('Stack', 'body', [{ type: 'Modal', props: { id: 'm', children: [node('SiteHeader', 'in-body')] } }]),
  ];

  it('says in plain words, on the block that is wrong, where it may stand and that one is enough', () => {
    const by = blockNotices(issueContent as never);
    expect(by.get('wrong')).toEqual(['The site footer block can only be placed directly in the site footer']);
    expect(by.get('two')).toEqual(['The site header block can only be placed directly in the site header']);
    expect(by.get('in-body')).toEqual(['The site header block can only be placed directly in the site header']);
    expect(by.has('one')).toBe(false);
    for (const message of [...by.values()].flat()) expect(message).not.toMatch(/props\.|content\./);
  });

  it('marks the second block of a zone as the extra one', () => {
    const by = blockNotices([node('Stack', 'site-header', [node('SiteHeader', 'a'), node('SiteHeader', 'b')])] as never);
    expect(by.get('b')).toEqual(['The site header can have only one header block']);
    expect(by.has('a')).toBe(false);
  });

  it('is empty for a good page and survives data it does not understand', () => {
    expect(blockNotices(CONTENT as never).size).toBe(0);
    expect(blockNotices([{ type: 'Stack', props: {} }] as never).size).toBe(0);
    expect(blockNotices(undefined as never).size).toBe(0);
  });
});

describe('the state of the palette as a comparable key', () => {
  it('goes there and back', () => {
    const content = [node('Stack', 'site-footer', [node('SiteFooter', 'ft')])];
    expect(stateOfKey(paletteKey(content, 'ft'))).toEqual({ zone: 'footer', hasReady: true });
    expect(stateOfKey(paletteKey(content, undefined))).toEqual({ zone: undefined, hasReady: false });
    expect(paletteKey(content, 'ft')).toBe(paletteKey(content, 'site-footer'));
  });
});
