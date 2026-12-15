import { renderToStaticMarkup } from 'react-dom/server';
import { Render } from '@puckeditor/core/rsc';
import type { PageNode } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { buildPuckConfig } from '../index';
import { bindProduct } from './bind-product';
import type { ProductContext } from './context';

const product: ProductContext = { id: 'p', name: 'Teapot', price: 250, currency: 'UAH', description: '', sku: '', images: [] };

const tree = (): PageNode[] => [
  {
    type: 'Stack',
    props: {
      id: 's1',
      children: [
        { type: 'Text', props: { id: 't1', text: 'x', source: 'product.name' } },
        { type: 'Text', props: { id: 't2', text: 'plain' } },
        { type: 'Button', props: { id: 'b1', label: 'Buy', action: 'addToCart' } },
        { type: 'Button', props: { id: 'b2', label: 'Go', href: '/' } },
      ],
    },
  } as PageNode,
];

const kids = (nodes: PageNode[]) => (nodes[0]!.props.children as PageNode[]);

describe('bindProduct', () => {
  it('binds nested bound nodes only', () => {
    const [text, plain, buy, link] = kids(bindProduct(tree(), product));
    expect(text!.props.product).toBe(product);
    expect(buy!.props.product).toBe(product);
    expect(plain!.props).not.toHaveProperty('product');
    expect(link!.props).not.toHaveProperty('product');
  });

  it('does not mutate the input', () => {
    const input = tree();
    const before = JSON.stringify(input);
    bindProduct(input, product);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('renders the bound product through Render', () => {
    const data = { root: { props: {} }, content: bindProduct(tree(), product) };
    const html = renderToStaticMarkup(<Render config={buildPuckConfig() as never} data={data as never} />);
    expect(html).toContain('Teapot');
    expect(html).toContain('plain');
  });
});

describe('Text with a site source', () => {
  const draw = (source: string, site: { email?: string; phone?: string } | undefined, editor = false) =>
    renderToStaticMarkup(
      <Render
        config={buildPuckConfig({ site, editor } as never) as never}
        data={{ root: { props: {} }, content: [{ type: 'Text', props: { id: 't', text: 'name@example.com', source } }] } as never}
      />,
    );

  it('shows the e-mail and the phone as plain text', () => {
    expect(draw('site.email', { email: 'hi@shop.test' })).toContain('>hi@shop.test<');
    expect(draw('site.phone', { phone: '+380 44 123 45 67' })).toContain('>+380 44 123 45 67<');
    expect(draw('site.email', { email: 'hi@shop.test' })).not.toContain('mailto:');
  });

  it('shows nothing when the value is not set, and never the placeholder text', () => {
    for (const site of [undefined, {}, { email: '' }, { phone: '+380 44 123 45 67' }]) {
      const html = draw('site.email', site);
      expect(html).not.toContain('<p');
      expect(html).not.toContain('name@example.com');
    }
  });

  it('shows the other value only for its own source', () => {
    expect(draw('site.phone', { email: 'hi@shop.test' })).not.toContain('hi@shop.test');
  });

  it('escapes the value', () => {
    const html = draw('site.email', { email: '"><img src=x onerror=alert(1)>' });
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });

  it('shows the placeholder in the editor, where nothing is published yet', () => {
    expect(draw('site.email', undefined, true)).toContain('name@example.com');
  });
});
