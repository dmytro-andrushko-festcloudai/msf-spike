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
        { type: 'Button', props: { id: 'b1', label: 'Buy', type: 'addToCart' } },
        { type: 'Button', props: { id: 'b2', label: 'Go', type: 'link', href: '/' } },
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
