import type { PageData } from '@msf/block-schema';
import type { PageFrame } from './seed';
import { contactData, deliveryData } from './seed';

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

export const SHOP_VIEWS: Record<SystemPageSlug, 'catalog' | 'product' | 'cart' | 'checkout' | 'order'> = {
  products: 'catalog',
  product: 'product',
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

export function systemPageData(slug: SystemPageSlug, frame: PageFrame): PageData {
  return {
    root: { props: { title: SHOP_PAGE_TITLES[slug] } },
    content: [...frame.header, { type: 'ShopContent', props: { id: `${slug}-content`, view: SHOP_VIEWS[slug] } }, ...frame.footer],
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
