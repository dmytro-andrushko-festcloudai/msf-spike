import { z } from 'zod';
import type { BlockDefinition } from './blocks';
import { BASE } from './base-blocks';
import { SizeValue } from './layout';
import { adaptive, blockSchema } from './props';

/** The blocks that show the products of the site. They take the catalog from the host, never from the page. */
export const SHOP_TYPES = ['ProductList', 'Cart'] as const;
export type ShopType = (typeof SHOP_TYPES)[number];

export const PRODUCT_LIST_MAX_PAGE_SIZE = 48;
export const PRODUCT_LIST_MAX_COLUMNS = 6;
export const PRODUCT_LIST_MAX_CARDS = 200;

/** The widest a product card grows, in px. The same value is the --product-card-max-width token in blocks/src/tokens.css. */
export const PRODUCT_CARD_MAX_WIDTH = 280;
export const PRODUCT_LIST_GAP = 16;
export const PRODUCT_LIST_SIDE_PADDING = 24;
export const PRODUCT_LIST_VERTICAL_PADDING = 48;
export const PRODUCT_LIST_MOBILE_PADDING = { vertical: 32, side: 16 } as const;

/** The widest a list of this many cards needs to be: the cards at their widest, the gaps and the side padding. */
export const productListMaxWidth = (columns: number) => `${columns * PRODUCT_CARD_MAX_WIDTH + (columns - 1) * PRODUCT_LIST_GAP + 2 * PRODUCT_LIST_SIDE_PADDING}px`;

/** How a product list starts on a new shop page or from the palette: centred, as wide as its cards allow, four columns, the same space above and below. The schema default stays four so stored pages read as before. */
export const SHOP_PRODUCT_LIST_STYLE = {
  columns: 4,
  maxWidth: productListMaxWidth(4),
  gap: `${PRODUCT_LIST_GAP}px`,
  margin: '0 auto',
  padding: `${PRODUCT_LIST_VERTICAL_PADDING}px ${PRODUCT_LIST_SIDE_PADDING}px`,
  adaptive: { tablet: { columns: 3 }, mobile: { columns: 2, padding: `${PRODUCT_LIST_MOBILE_PADDING.vertical}px ${PRODUCT_LIST_MOBILE_PADDING.side}px` } },
} as const;

const PAGE_SIZE_MESSAGE = 'Products per page: a whole number from 1 to 48';
const COLUMNS_MESSAGE = 'Products per row: a whole number from 1 to 6';

const ProductListSchema = blockSchema(
  {
    source: z.enum(['all', 'recent']).default('all'),
    search: z.boolean().default(false),
    sort: z.boolean().default(false),
    pagination: z.boolean().default(false),
    loadMore: z.boolean().default(false),
    pageSize: z.number().int({ message: PAGE_SIZE_MESSAGE }).min(1, { message: PAGE_SIZE_MESSAGE }).max(PRODUCT_LIST_MAX_PAGE_SIZE, { message: PAGE_SIZE_MESSAGE }).default(12),
    showSummary: z.boolean().default(false),
    layout: z.enum(['grid', 'carousel']).default('grid'),
    columns: adaptive(z.number().int({ message: COLUMNS_MESSAGE }).min(1, { message: COLUMNS_MESSAGE }).max(PRODUCT_LIST_MAX_COLUMNS, { message: COLUMNS_MESSAGE }).default(4)),
    gap: adaptive(SizeValue.optional()),
    emptyText: z.string().max(120).optional(),
  },
  BASE,
);

/** The type name, for code that also holds a visitor-facing word spelled the same. */
export const CART_BLOCK = 'Cart' as const;

export const CART_VIEWS = ['cart', 'checkout', 'order'] as const;

const CartSchema = blockSchema({ view: z.enum(CART_VIEWS) }, BASE);

type Def = Omit<BlockDefinition, 'type'> & { type: ShopType };
const def = (d: Def) => d as unknown as BlockDefinition;

export const shopDefinitions: Record<ShopType, BlockDefinition> = {
  ProductList: def({
    type: 'ProductList',
    label: 'Products',
    category: 'commerce',
    description:
      "The products of this site as cards with a photo, name, price, a Sale mark and an add to cart button. It needs no setup. source is all (every product) or recent (the products this visitor opened lately, remembered in their browser). search adds a search box, sort a sort menu, pagination page buttons (pageSize is 1 to 48), loadMore a Show more button instead of pages (not together with pagination), showSummary the line \"Showing N of M\". layout is grid or carousel; columns is how many products are in a row (1 to 6), separately for tablet and mobile. emptyText is shown when there are no products. The products come from the site's catalog, not from this block.",
    schema: ProductListSchema,
    defaults: { source: 'all', search: false, sort: false, pagination: false, loadMore: false, pageSize: 12, showSummary: false, layout: 'grid', columns: 4, gap: '16px', adaptive: { tablet: { columns: 3 }, mobile: { columns: 2 } } },
    examples: [
      {
        source: 'all',
        search: true,
        sort: true,
        pagination: true,
        pageSize: 8,
        showSummary: true,
        layout: 'grid',
        columns: 4,
        gap: '16px',
        adaptive: { tablet: { columns: 3 }, mobile: { columns: 2 } },
        emptyText: 'No products yet',
      },
    ],
  }),
  Cart: def({
    type: 'Cart',
    label: 'Cart',
    category: 'commerce',
    description: 'The working part of a system shop page: the cart, the checkout form or the order confirmation (view). It belongs to that page only; do not add it elsewhere.',
    schema: CartSchema,
    defaults: { view: 'cart' },
    examples: [{ view: 'cart' }],
  }),
};
