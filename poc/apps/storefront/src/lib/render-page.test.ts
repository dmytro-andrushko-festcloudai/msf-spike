import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PageData } from '@msf/block-schema';
import { validatePage } from '@msf/block-schema';
import type { Product } from '@msf/data';
import { renderPage } from './render-page';

const products = (id: string): Product[] =>
  id === 'featured' ? [{ id: 'p1', collectionId: 'featured', sku: 'P1', name: 'Nested product', description: '', price: 10, imageUrl: 'https://e.com/p.jpg' }] : [];

const grid = (id: string, collectionId: string) => ({ type: 'ProductGrid' as const, props: { id, collectionId, limit: 6, columns: 3 } });
const stack = (id: string, children: unknown[]) => ({ type: 'Stack' as const, props: { id, direction: 'row', gap: '16px', children } });

const mixed: PageData = {
  content: [
    { type: 'Banner', props: { id: 'b1', title: 'Flat banner', ctaLabel: 'Go', ctaHref: '/catalog' } },
    stack('s1', [
      { type: 'Text', props: { id: 't1', text: 'Hello' } },
      stack('s2', [grid('g1', 'featured'), { type: 'Text', props: { id: 't2', text: 'Hello' } }]),
    ]),
    stack('s3', [{ type: 'Text', props: { id: 't3', text: 'Hello' } }]),
    grid('g2', 'other'),
  ],
  root: { props: {} },
} as PageData;

const render = (data: PageData) => renderToStaticMarkup(createElement('div', null, renderPage(data, {}, products)));

describe('renderPage with trees', () => {
  it('the mixed page is valid', () => {
    const v = validatePage(mixed);
    expect(v.ok ? [] : v.issues).toEqual([]);
  });

  it('renders flat blocks and the Stack tree inside <main>, with products for the nested grid', () => {
    const html = render(mixed);
    const main = /<main\b[^>]*>([\s\S]*)<\/main>/.exec(html)![1]!;
    expect(main).toContain('Flat banner');
    expect(main).toContain('Nested product');
    expect(main.match(/<section class="_grid_/g)).toHaveLength(2);
    expect(main.match(/<h3[^>]*>Nested product/g)).toHaveLength(1);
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
