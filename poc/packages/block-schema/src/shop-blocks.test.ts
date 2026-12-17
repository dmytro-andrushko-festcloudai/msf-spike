import { describe, expect, it } from 'vitest';
import { blockDefinitions } from './blocks';
import { PRODUCT_CARD_MAX_WIDTH, PRODUCT_LIST_GAP, PRODUCT_LIST_MOBILE_PADDING, PRODUCT_LIST_SIDE_PADDING, PRODUCT_LIST_VERTICAL_PADDING, productListMaxWidth, SHOP_PRODUCT_LIST_STYLE, SHOP_TYPES, shopDefinitions } from './shop-blocks';
import { validateTree } from './tree-rules';
import { validatePage, type PageNode } from './validate';

const parse = (props: unknown) => shopDefinitions.ProductList.schema.safeParse(props);
const valid = (props: unknown) => parse(props).success;
const issues = (nodes: PageNode[]) => validateTree(nodes).map((i) => i.message);
const list = (props: Record<string, unknown> = {}): PageNode => ({ type: 'ProductList', props: { id: 'pl', ...props } }) as PageNode;

describe('SHOP_TYPES', () => {
  it('lists the blocks that show the shop, each registered in the commerce category', () => {
    expect(SHOP_TYPES).toEqual(['ProductList', 'Cart']);
    for (const type of SHOP_TYPES) expect(blockDefinitions[type].category, type).toBe('commerce');
    expect(blockDefinitions).not.toHaveProperty('ProductGrid');
    expect(blockDefinitions).not.toHaveProperty('ShopContent');
  });
});

describe('ProductList', () => {
  it('needs no setup: every product as a grid of four, with every option off', () => {
    expect(parse({}).data).toMatchObject({ source: 'all', search: false, sort: false, pagination: false, loadMore: false, showSummary: false, layout: 'grid', pageSize: 12, columns: 4 });
  });

  it('takes from 1 to 48 products per page and from 1 to 6 per row', () => {
    for (const pageSize of [1, 48]) expect(valid({ pageSize }), String(pageSize)).toBe(true);
    for (const pageSize of [0, 49, 2.5, '12']) expect(valid({ pageSize }), String(pageSize)).toBe(false);
    for (const columns of [1, 6]) expect(valid({ columns }), String(columns)).toBe(true);
    for (const columns of [0, 7, 1.5]) expect(valid({ columns }), String(columns)).toBe(false);
  });

  it('shows all the products or the ones the visitor looked at lately, and nothing else', () => {
    for (const source of ['all', 'recent']) expect(valid({ source }), source).toBe(true);
    for (const source of ['related', 'category', '', 1]) expect(valid({ source }), String(source)).toBe(false);
  });

  it('knows the layouts of a closed list and a text for an empty list', () => {
    for (const layout of ['grid', 'carousel']) expect(valid({ layout })).toBe(true);
    expect(valid({ layout: 'masonry' })).toBe(false);
    expect(valid({ emptyText: 'Nothing here' })).toBe(true);
    expect(valid({ emptyText: 'x'.repeat(121) })).toBe(false);
  });

  it('refuses unknown fields and anything that is not a switch', () => {
    expect(valid({ extra: 1 })).toBe(false);
    expect(valid({ search: 'yes' })).toBe(false);
    expect(valid({ collectionId: 'featured' })).toBe(false);
  });

  it('cannot have page buttons and a Show more button together, and says so', () => {
    expect(issues([list({ pagination: true, loadMore: true })])).toEqual(['Choose page buttons or Show more, not both']);
    expect(issues([list({ pagination: true })])).toEqual([]);
    expect(issues([list({ loadMore: true })])).toEqual([]);
  });

  it('has no pages or Show more in a carousel, and says so', () => {
    expect(issues([list({ layout: 'carousel', pagination: true })])).toEqual(['Page buttons and Show more work only in a grid']);
    expect(issues([list({ layout: 'carousel', loadMore: true })])).toEqual(['Page buttons and Show more work only in a grid']);
    expect(issues([list({ layout: 'carousel' })])).toEqual([]);
  });

  it('is not put inside a clickable container', () => {
    const stack = { type: 'Stack', props: { id: 's', href: '/x', children: [list()] } } as PageNode;
    expect(issues([stack]).length).toBeGreaterThan(0);
  });

  it('has valid defaults and examples, and its page validates', () => {
    const def = shopDefinitions.ProductList;
    expect(valid(def.defaults)).toBe(true);
    for (const example of def.examples) expect(valid(example)).toBe(true);
    expect(validatePage({ root: { props: {} }, content: [list(def.defaults as Record<string, unknown>)] }).ok).toBe(true);
  });
});

describe('Cart', () => {
  const cart = shopDefinitions.Cart.schema;

  it('shows the cart, the checkout or the order confirmation, and nothing else', () => {
    for (const view of ['cart', 'checkout', 'order']) expect(cart.safeParse({ view }).success, view).toBe(true);
    for (const view of ['catalog', 'product', '', 1]) expect(cart.safeParse({ view }).success, String(view)).toBe(false);
    expect(cart.safeParse({}).success).toBe(false);
    expect(cart.safeParse({ view: 'cart', extra: 1 }).success).toBe(false);
  });

  it('has valid defaults and examples', () => {
    expect(cart.safeParse(shopDefinitions.Cart.defaults).success).toBe(true);
    for (const example of shopDefinitions.Cart.examples) expect(cart.safeParse(example).success).toBe(true);
  });

  it('is not put inside a clickable container', () => {
    const node = { type: 'Cart', props: { id: 'c', view: 'cart' } } as PageNode;
    const stack = { type: 'Stack', props: { id: 's', href: '/x', children: [node] } } as PageNode;
    expect(issues([stack]).length).toBeGreaterThan(0);
  });
});

describe('quantity for add to cart', () => {
  const input = (id: string, props: Record<string, unknown> = {}): PageNode => ({ type: 'Input', props: { id, type: 'number', ...props } }) as PageNode;
  const add = (props: Record<string, unknown> = {}): PageNode => ({ type: 'Button', props: { id: 'buy', label: 'Buy', action: 'addToCart', ...props } }) as PageNode;
  const stack = (...children: PageNode[]): PageNode => ({ type: 'Stack', props: { id: 'box', children } }) as PageNode;
  const NOT_A_NUMBER = 'Choose a number field on this page';

  it('takes the id of a block, written the way every id is', () => {
    const schema = blockDefinitions.Button.schema;
    expect(schema.safeParse({ label: 'Buy', action: 'addToCart', quantityFrom: 'qty' }).success).toBe(true);
    for (const quantityFrom of ['a b', '', 'x'.repeat(65), '<script>']) expect(schema.safeParse({ label: 'Buy', action: 'addToCart', quantityFrom }).success, quantityFrom).toBe(false);
    expect(blockDefinitions.Image.schema.safeParse({ alt: '', source: 'product.image', action: 'addToCart', quantityFrom: 'qty' }).success).toBe(true);
  });

  it('reads the quantity from a number field of the page', () => {
    expect(issues([stack(input('qty'), add({ quantityFrom: 'qty' }))])).toEqual([]);
    expect(issues([add({ quantityFrom: 'qty' }), input('qty')])).toEqual([]);
  });

  it('refuses a field that is missing, is not a number field or is not a field at all', () => {
    expect(issues([add({ quantityFrom: 'qty' })])).toEqual([NOT_A_NUMBER]);
    expect(issues([input('qty', { type: 'text' }), add({ quantityFrom: 'qty' })])).toEqual([NOT_A_NUMBER]);
    expect(issues([stack(), add({ quantityFrom: 'box' })])).toEqual([NOT_A_NUMBER]);
  });

  it('is only for the add to cart action', () => {
    expect(issues([input('qty'), add({ action: 'toggleWishlist', quantityFrom: 'qty' })])).toEqual(['A quantity field only works with Add to cart']);
  });

  it('does not read a field that sits inside a repeated block', () => {
    const inList = { type: 'List', props: { id: 'lst', children: [input('qty')] } } as PageNode;
    expect(issues([inList, add({ quantityFrom: 'qty' })])).toEqual([NOT_A_NUMBER]);
  });
});

describe('product card width', () => {
  it('has one card width, and the starting list width follows from it', () => {
    expect(PRODUCT_CARD_MAX_WIDTH).toBe(280);
    expect(productListMaxWidth(4)).toBe(`${4 * PRODUCT_CARD_MAX_WIDTH + 3 * PRODUCT_LIST_GAP + 2 * PRODUCT_LIST_SIDE_PADDING}px`);
    expect(productListMaxWidth(3)).toBe(`${3 * PRODUCT_CARD_MAX_WIDTH + 2 * PRODUCT_LIST_GAP + 2 * PRODUCT_LIST_SIDE_PADDING}px`);
    expect(SHOP_PRODUCT_LIST_STYLE.maxWidth).toBe(productListMaxWidth(SHOP_PRODUCT_LIST_STYLE.columns));
    expect(SHOP_PRODUCT_LIST_STYLE.gap).toBe(`${PRODUCT_LIST_GAP}px`);
    expect(SHOP_PRODUCT_LIST_STYLE.padding).toBe(`${PRODUCT_LIST_VERTICAL_PADDING}px ${PRODUCT_LIST_SIDE_PADDING}px`);
    expect(SHOP_PRODUCT_LIST_STYLE.adaptive.mobile.padding).toBe(`${PRODUCT_LIST_MOBILE_PADDING.vertical}px ${PRODUCT_LIST_MOBILE_PADDING.side}px`);
  });
  it('starts with the same space above and below, on desktop and on a phone', () => {
    const [top, side, bottom] = SHOP_PRODUCT_LIST_STYLE.padding.split(' ');
    expect(bottom ?? top).toBe(top);
    expect(side).toBeDefined();
    const [mobileTop, , mobileBottom] = SHOP_PRODUCT_LIST_STYLE.adaptive.mobile.padding.split(' ');
    expect(mobileBottom ?? mobileTop).toBe(mobileTop);
  });

  it('starts a list that the schema accepts, with tablet and mobile still adaptive', () => {
    expect(valid(structuredClone(SHOP_PRODUCT_LIST_STYLE))).toBe(true);
    expect(SHOP_PRODUCT_LIST_STYLE.adaptive.tablet.columns).toBeLessThan(SHOP_PRODUCT_LIST_STYLE.columns);
    expect(SHOP_PRODUCT_LIST_STYLE.adaptive.mobile.columns).toBeLessThanOrEqual(SHOP_PRODUCT_LIST_STYLE.adaptive.tablet.columns);
  });
});
