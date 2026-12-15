import { blockDefinitions, validatePage, walkNodes, type PageNode } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { createMockData } from './mock-data';
import { productPage, systemPageData } from './shop-pages';

const nodes = (content: PageNode[]) => {
  const out: PageNode[] = [];
  walkNodes(content, (n) => out.push(n));
  return out;
};

const FRAME = { header: [], footer: [] };

describe('the product page', () => {
  const content = systemPageData('product', FRAME).content;
  const all = nodes(content);

  it('is built of the blocks of the palette, with none of the old product blocks', () => {
    const types = new Set(all.map((n) => n.type));
    for (const old of ['ProductSection', 'ProductTitle', 'ProductPrice', 'BuyButton', 'StockStatus', 'ProductDescription']) expect(types.has(old as never), old).toBe(false);
    for (const type of ['Grid', 'ProductGallery', 'Stack', 'Text', 'Input', 'Button']) expect(types.has(type as never), type).toBe(true);
  });

  it('shows the name, price, old price, availability and description of the product', () => {
    const sources = all.filter((n) => n.type === 'Text').map((n) => n.props.source);
    expect(sources).toEqual(expect.arrayContaining(['product.name', 'product.price', 'product.compareAtPrice', 'product.stockStatus', 'product.description']));
  });

  it('lets the visitor choose how many, and the button reads that field', () => {
    const field = all.find((n) => n.type === 'Input')!;
    const button = all.find((n) => n.type === 'Button')!;
    expect(field.props.type).toBe('number');
    expect(button.props.action).toBe('addToCart');
    expect(button.props.quantityFrom).toBe(field.props.id);
  });

  it('is a valid page whose blocks carry every value the schema fills in, so a publish reads back unchanged', () => {
    const page = { root: { props: { title: 'Product' } }, content };
    expect(validatePage(page).ok).toBe(true);
    for (const node of all) {
      if (node.type === 'ProductGallery') continue;
      const { id, ...own } = node.props;
      const parsed = blockDefinitions[node.type].schema.parse(own) as Record<string, unknown>;
      expect(parsed, `${node.type} ${id}`).toEqual(own);
    }
  });

  it('gives every block an id of its own', () => {
    const ids = all.map((n) => n.props.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('is a new copy each time', () => {
    expect(productPage()).not.toBe(productPage());
    expect(productPage()).toEqual(productPage());
  });
});

describe('saving the product page', () => {
  const tenant = 'tenant-a';

  it('refuses a page that cannot sell the product, and says what is missing', async () => {
    const data = createMockData();
    const store = await data.stores.create(tenant, { name: 'Shop', subdomain: 'shop-x', templateId: 'tpl-empty', shopEnabled: true, catalogId: 'col-drinks' } as never, 'user-a');
    const draft = await data.pages.getDraft(tenant, store.id, 'product', 'uk');
    const without = { ...draft.data, content: draft.data.content.filter((n) => n.type !== 'Grid') };
    await expect(data.pages.saveDraft(tenant, store.id, 'product', 'uk', without, 'editor', 'user-a')).rejects.toThrow(/cannot be saved without: Add to cart button/);
  });
});
