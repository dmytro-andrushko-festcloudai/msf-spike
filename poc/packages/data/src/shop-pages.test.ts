import { blockDefinitions, validatePage, walkNodes, type PageNode } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { createMockData } from './mock-data';
import { isSafeHrefValue } from '@msf/block-schema';
import { productPage, SHOP_INFO_PAGES, systemPageData } from './shop-pages';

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

describe('the information pages of a new shop', () => {
  const SAME_SITE = new Set(['/delivery', '/returns', '/contact', '/privacy', '/terms']);
  const pageOf = (slug: string) => SHOP_INFO_PAGES.find(([s]) => s === slug)![1]('Shop', FRAME);

  for (const slug of ['terms', 'privacy', 'returns', 'contact', 'delivery']) {
    describe(slug, () => {
      const data = pageOf(slug);
      const all = nodes(data.content);
      const headings = all.filter((n) => n.type === 'Text' && n.props.variant === 'h2');

      it('has at least three titled sections and a title', () => {
        expect(headings.length).toBeGreaterThanOrEqual(slug === 'contact' ? 3 : 4);
        expect(all.some((n) => n.type === 'Text' && n.props.variant === 'h1')).toBe(true);
      });

      it('is a valid page with unique ids and values the schema would fill in anyway', () => {
        expect(validatePage(data).ok).toBe(true);
        const ids = all.map((n) => n.props.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const node of all) {
          const { id, ...own } = node.props;
          expect(blockDefinitions[node.type].schema.parse(own), `${node.type} ${id}`).toEqual(own);
        }
      });

      it('links only to safe pages of the same site', () => {
        for (const node of all.filter((n) => n.props.href !== undefined)) {
          expect(isSafeHrefValue(node.props.href)).toBe(true);
          expect(SAME_SITE.has(node.props.href as string), String(node.props.href)).toBe(true);
        }
      });

      it('uses only blocks of the closed list', () => {
        const allowed = new Set(['TextSection', 'Text', 'Link', 'ContactSection', 'Stack', 'Form', 'Input', 'Button', 'Checkbox']);
        for (const node of all) expect(allowed.has(node.type), node.type).toBe(true);
      });
    });
  }

  it('leaves the owner visible placeholders for what only the owner knows', () => {
    const text = (slug: string) => nodes(pageOf(slug).content).map((n) => String(n.props.text ?? '')).join('\n');
    expect(text('terms')).toContain('[Your company name]');
    expect(text('privacy')).toContain('[Your company name]');
    expect(text('contact')).toMatch(/\[.+\]/);
  });

  it('points the terms to the delivery and returns pages', () => {
    const hrefs = nodes(pageOf('terms').content).map((n) => n.props.href);
    expect(hrefs).toEqual(expect.arrayContaining(['/delivery', '/returns']));
  });
});

describe('the Products page of a new shop', () => {
  it('starts with three columns, two on a tablet and one on a phone', () => {
    const list = nodes(systemPageData('products', FRAME).content).find((n) => n.type === 'ProductList');
    expect(list?.props).toMatchObject({ columns: 3, adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } } });
    expect(validatePage(systemPageData('products', FRAME)).ok).toBe(true);
  });

  it('is centred, at most 1440px wide, with room at the sides', () => {
    const list = nodes(systemPageData('products', FRAME).content).find((n) => n.type === 'ProductList');
    expect(list?.props).toMatchObject({ maxWidth: '1440px', margin: '0 auto', padding: '0 24px', adaptive: { mobile: { padding: '0 16px' } } });
  });
});
