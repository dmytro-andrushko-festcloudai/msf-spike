import { blockDefinitions, type PageData, type PageNode } from '@msf/block-schema';
import type { PageFrame } from './seed';
import { made, textSection } from './content-blocks';
import { contactData, deliveryData, productList } from './seed';
import { shopTextsOf } from './shop-texts';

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

/** The product page: the gallery beside the name, price, availability, description, a quantity field and the Add to cart button. */
export function productPage(locale = 'en'): PageNode[] {
  const words = shopTextsOf(locale);
  const text = (id: string, source: string, variant: string): PageNode => made('Text', { id, text: words.titles.product, source, variant });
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
            made('Input', { id: PRODUCT_QUANTITY_ID, name: 'quantity', label: words.quantity, type: 'number', min: 1, max: 99, step: 1, stepper: true, placeholder: '1' }),
            made('Button', { id: 'product-add', label: words.addToCart, action: 'addToCart', quantityFrom: PRODUCT_QUANTITY_ID, variant: 'primary', size: 'lg' }),
            { type: 'ProductMeta', props: { id: 'product-meta', ...clone(blockDefinitions.ProductMeta.defaults as object) } },
          ],
        }),
      ],
    }),
  ];
}

const clone = <T>(value: T): T => structuredClone(value);

/** A system page's tree in a language; English unless the site's language says otherwise. */
export function systemPageData(slug: SystemPageSlug, frame: PageFrame, locale = 'en'): PageData {
  return {
    root: { props: { title: shopTextsOf(locale).titles[slug] } },
    content: [
      ...frame.header,
      ...(slug === 'product'
        ? productPage(locale)
        : [
            slug === 'products'
              ? productList('products-content', { search: true, sort: true, pagination: true })
              : ({ type: 'Cart', props: { id: `${slug}-content`, view: SHOP_VIEWS[slug] } } as PageNode),
          ]),
      ...frame.footer,
    ],
  };
}

/** The 404 page a language starts with when it is added without a copy of the pages. */
export function notFoundPageData(frame: PageFrame, locale: string): PageData {
  const words = shopTextsOf(locale);
  const text = (id: string, value: string, variant: string) => made('Text', { id, text: value, variant, align: 'center' });
  return {
    root: { props: { title: words.notFoundHeading } },
    content: [
      ...frame.header,
      made('FeaturesSection', {
        id: 'not-found-section',
        as: 'section',
        direction: 'column',
        gap: '24px',
        padding: '48px 24px',
        children: [
          text('not-found-heading', words.notFoundHeading, 'h2'),
          text('not-found-text', words.notFoundText, 'body'),
          made('Button', { id: 'not-found-home', label: words.notFoundButton, href: '/', variant: 'primary', size: 'lg' }),
        ],
      }),
      ...frame.footer,
    ],
  };
}

type PageBuild = (name: string, frame: PageFrame) => PageData;

const textPage =
  (slug: 'terms' | 'privacy' | 'returns', body: string): PageBuild =>
  (_name, frame) => ({
    root: { props: { title: SHOP_PAGE_TITLES[slug] } },
    content: [...frame.header, textSection(`${slug}-text`, SHOP_PAGE_TITLES[slug], body), ...frame.footer],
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
