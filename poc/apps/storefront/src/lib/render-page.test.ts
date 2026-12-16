import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PageData } from '@msf/block-schema';
import { DEFAULT_THEME, validatePage } from '@msf/block-schema';
import { PortalHost } from '@msf/blocks';
import { renderPage, usesHomeOverlay } from './render-page';

const site = { products: [{ id: 'p1', name: 'Nested product', price: 10, imageUrl: 'https://e.com/p.jpg' }], shop: false };

const grid = (id: string, _collection: string) => ({ type: 'ProductList' as const, props: { id, columns: 3 } });
const stack = (id: string, children: unknown[]) => ({ type: 'Stack' as const, props: { id, direction: 'row', gap: '16px', children } });

const mixed: PageData = {
  content: [
    { type: 'Link', props: { id: 'b1', text: 'Flat link', href: '/catalog' } },
    stack('s1', [
      { type: 'Text', props: { id: 't1', text: 'Hello' } },
      stack('s2', [grid('g1', 'featured'), { type: 'Text', props: { id: 't2', text: 'Hello' } }]),
    ]),
    stack('s3', [{ type: 'Text', props: { id: 't3', text: 'Hello' } }]),
    grid('g2', 'other'),
  ],
  root: { props: {} },
} as PageData;

const render = (data: PageData) => renderToStaticMarkup(createElement('div', null, renderPage(data, DEFAULT_THEME, site)));

describe('renderPage popup host', () => {
  const hasPortalHost = (node: unknown): boolean => {
    if (Array.isArray(node)) return node.some(hasPortalHost);
    if (node === null || typeof node !== 'object') return false;
    const element = node as { type?: unknown; props?: { children?: unknown } };
    return element.type === PortalHost || hasPortalHost(element.props?.children);
  };

  it('mounts the one portal host next to the action dispatcher, and it adds nothing to the HTML', () => {
    expect(hasPortalHost(renderPage(mixed, DEFAULT_THEME, site))).toBe(true);
    expect(render(mixed)).not.toContain('msf-portal');
  });
});

describe('renderPage with trees', () => {
  it('the mixed page is valid', () => {
    const v = validatePage(mixed);
    expect(v.ok ? [] : v.issues).toEqual([]);
  });

  it('renders flat blocks and the Stack tree inside <main>, with products for the nested grid', () => {
    const html = render(mixed);
    const main = /<main\b[^>]*>([\s\S]*)<\/main>/.exec(html)![1]!;
    expect(main).toContain('Flat link');
    expect(main).toContain('Nested product');
    expect(main.match(/data-product-grid/g)).toHaveLength(2);
    expect(main.match(/<h3[^>]*>Nested product/g)).toHaveLength(2);
  });

  it('hoists identical style rules once and emits no <script>', () => {
    const html = render(mixed);
    expect(html).not.toContain('<script');
    const hrefs = [...html.matchAll(/<style\b[^>]*data-href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs.length).toBeGreaterThan(0);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    const stackAtoms = [...new Set(html.match(/\ba-[a-z0-9]+\b/g))];
    expect(stackAtoms.length).toBeGreaterThan(0);
    const css = [...html.matchAll(/<style\b[^>]*>([^<]*)<\/style>/g)].map((m) => m[1]!).join('');
    for (const atom of stackAtoms) expect(css.split(`.${atom}{`)).toHaveLength(2);
  });

  it('puts the style tags before the page content', () => {
    const html = render(mixed);
    expect(html.indexOf('<style')).toBeLessThan(html.indexOf('<main'));
  });
});

describe('the site header over the first section', () => {
  const withHeader = (overlay: string): PageData =>
    ({
      content: [
        { type: 'Stack', props: { id: 'site-header', as: 'header', direction: 'column', children: [{ type: 'SiteHeader', props: { id: 'site-header-block', overlay, items: [{ label: 'Shop', href: '/catalog' }] } }] } },
        { type: 'Text', props: { id: 't1', text: 'Hello' } },
      ],
      root: { props: {} },
    }) as unknown as PageData;
  const html = (overlay: string, home?: boolean) => renderToStaticMarkup(createElement('div', null, renderPage(withHeader(overlay), DEFAULT_THEME, site, { home })));

  it('is drawn over the first section on the home page only for "home", and everywhere for "all"', () => {
    expect(html('home', true)).toContain('data-overlay="light"');
    expect(html('home', false)).not.toContain('data-overlay');
    expect(html('home')).not.toContain('data-overlay');
    expect(html('all', false)).toContain('data-overlay="light"');
    expect(html('off', true)).not.toContain('data-overlay');
  });

  it('knows from the tree whether the page has to be told it is the home page', () => {
    expect(usesHomeOverlay(withHeader('home').content)).toBe(true);
    expect(usesHomeOverlay(withHeader('all').content)).toBe(false);
    expect(usesHomeOverlay(withHeader('off').content)).toBe(false);
    expect(usesHomeOverlay(mixed.content)).toBe(false);
  });
});
