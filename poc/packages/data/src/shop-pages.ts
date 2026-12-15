import { blockDefinitions, type PageData, type PageNode } from '@msf/block-schema';
import type { PageFrame } from './seed';
import { contactData, deliveryData, productList } from './seed';

/** The pages the storefront itself renders for a shop, with the address each one answers on. */
export const SYSTEM_PAGE_PATHS = {
  products: '/products',
  product: '/products/[productId]',
  cart: '/cart',
  checkout: '/checkout',
  order: '/order/[token]',
} as const;

export type SystemPageSlug = keyof typeof SYSTEM_PAGE_PATHS;

export const isSystemSlug = (slug: string): slug is SystemPageSlug => Object.hasOwn(SYSTEM_PAGE_PATHS, slug);

/** The view of the `Cart` block each of these system pages works through; the catalog and the product page are built of their own blocks. */
export const SHOP_VIEWS: Record<Exclude<SystemPageSlug, 'product' | 'products'>, 'cart' | 'checkout' | 'order'> = {
  cart: 'cart',
  checkout: 'checkout',
  order: 'order',
};

/** Page titles carry no site name: the storefront adds it to the HTML `<title>`. */
export const SHOP_PAGE_TITLES = {
  products: 'Products',
  product: 'Product',
  cart: 'Cart',
  checkout: 'Checkout',
  order: 'Your order',
  delivery: 'Delivery & payment',
  contact: 'Contact',
  terms: 'Terms of service',
  privacy: 'Privacy policy',
  returns: 'Returns & refunds',
} as const;

type ShopPageSlug = keyof typeof SHOP_PAGE_TITLES;

// What followed "<name> — " in the titles shop pages were generated with before.
const PREFIXED_SUFFIXES: Record<ShopPageSlug, string> = {
  products: 'products',
  product: 'product',
  cart: 'cart',
  checkout: 'checkout',
  order: 'your order',
  delivery: 'доставка та оплата', // uk-input
  contact: 'контакти', // uk-input
  terms: 'terms of service',
  privacy: 'privacy policy',
  returns: 'returns',
};

/** The clean title of a shop page that still has a generated, prefixed one; titles the owner wrote stay. */
export function cleanShopTitle(slug: string, title: string | undefined): string | undefined {
  if (!Object.hasOwn(SHOP_PAGE_TITLES, slug) || !title?.endsWith(` — ${PREFIXED_SUFFIXES[slug as ShopPageSlug]}`)) return title;
  return SHOP_PAGE_TITLES[slug as ShopPageSlug];
}

const PRODUCT_QUANTITY_ID = 'product-quantity';

const made = (type: PageNode['type'], { id, ...own }: Record<string, unknown>): PageNode => ({
  type,
  props: { id, ...(blockDefinitions[type].schema.parse(own) as object) } as PageNode['props'],
});

/** The product page: the gallery beside the name, price, availability, description, a quantity field and the Add to cart button. */
export function productPage(): PageNode[] {
  const text = (id: string, source: string, variant: string): PageNode => made('Text', { id, text: 'Product', source, variant });
  return [
    made('Grid', {
      id: 'product-grid',
      columns: 2,
      gap: '32px',
      adaptive: { tablet: { columns: 1 }, mobile: { columns: 1 } },
      children: [
        { type: 'ProductGallery', props: { id: 'product-gallery', ...clone(blockDefinitions.ProductGallery.defaults as object) } },
        made('Stack', {
          id: 'product-details',
          direction: 'column',
          gap: '16px',
          children: [
            text('product-name', 'product.name', 'h1'),
            text('product-price', 'product.price', 'h2'),
            text('product-old-price', 'product.compareAtPrice', 'small'),
            text('product-stock', 'product.stockStatus', 'small'),
            text('product-description', 'product.description', 'body'),
            made('Input', { id: PRODUCT_QUANTITY_ID, name: 'quantity', label: 'Quantity', type: 'number', min: 1, max: 99, step: 1, stepper: true, placeholder: '1' }),
            made('Button', { id: 'product-add', label: 'Add to cart', action: 'addToCart', quantityFrom: PRODUCT_QUANTITY_ID, variant: 'primary', size: 'lg' }),
            { type: 'ProductMeta', props: { id: 'product-meta', ...clone(blockDefinitions.ProductMeta.defaults as object) } },
          ],
        }),
      ],
    }),
  ];
}

const clone = <T>(value: T): T => structuredClone(value);

export function systemPageData(slug: SystemPageSlug, frame: PageFrame): PageData {
  return {
    root: { props: { title: SHOP_PAGE_TITLES[slug] } },
    content: [
      ...frame.header,
      ...(slug === 'product'
        ? productPage()
        : [
            slug === 'products'
              ? productList('products-content', { search: true, sort: true, pagination: true })
              : ({ type: 'Cart', props: { id: `${slug}-content`, view: SHOP_VIEWS[slug] } } as PageNode),
          ]),
      ...frame.footer,
    ],
  };
}

type PageBuild = (name: string, frame: PageFrame) => PageData;

const textPage =
  (slug: 'terms' | 'privacy' | 'returns', body: string): PageBuild =>
  (_name, frame) => ({
    root: { props: { title: SHOP_PAGE_TITLES[slug] } },
    content: [...frame.header, { type: 'RichText', props: { id: `${slug}-text`, heading: SHOP_PAGE_TITLES[slug], body } }, ...frame.footer],
  });

const titled =
  (slug: ShopPageSlug, build: PageBuild): PageBuild =>
  (name, frame) => {
    const data = build(name, frame);
    return { ...data, root: { props: { ...data.root.props, title: SHOP_PAGE_TITLES[slug] } } };
  };

/** Added once when a site gets a shop; unlike the system pages the owner may remove them. */
export const SHOP_INFO_PAGES: [slug: string, build: PageBuild][] = [
  ['delivery', titled('delivery', deliveryData)],
  ['contact', titled('contact', contactData)],
  [
    'terms',
    textPage('terms', 'By placing an order you accept these terms.\n\nPrices and availability are those shown at the moment of the order.'),
  ],
  [
    'privacy',
    textPage(
      'privacy',
      'We keep your name and phone number only to handle your order.\n\nWe do not pass them to anyone else without your consent.',
    ),
  ],
  [
    'returns',
    textPage('returns', 'You may return a product within 14 days of receiving it, unused and in its packaging.\n\nContact us to arrange a return.'),
  ],
];
