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

const SYSTEM_TITLES: Record<SystemPageSlug, string> = {
  products: 'Products',
  product: 'Product',
  cart: 'Cart',
  checkout: 'Checkout',
  order: 'Your order',
};

export function systemPageData(name: string, slug: SystemPageSlug, frame: PageFrame): PageData {
  return {
    root: { props: { title: `${name} — ${SYSTEM_TITLES[slug].toLowerCase()}` } },
    content: [...frame.header, { type: 'ShopContent', props: { id: `${slug}-content`, view: SHOP_VIEWS[slug] } }, ...frame.footer],
  };
}

const textPage =
  (slug: string, heading: string, body: string) =>
  (name: string, frame: PageFrame): PageData => ({
    root: { props: { title: `${name} — ${heading.toLowerCase()}` } },
    content: [...frame.header, { type: 'RichText', props: { id: `${slug}-text`, heading, body } }, ...frame.footer],
  });

/** Added once when a site gets a shop; unlike the system pages the owner may remove them. */
export const SHOP_INFO_PAGES: [slug: string, build: (name: string, frame: PageFrame) => PageData][] = [
  ['delivery', deliveryData],
  ['contact', contactData],
  [
    'terms',
    textPage(
      'terms',
      'Terms of service',
      'By placing an order you accept these terms.\n\nPrices and availability are those shown at the moment of the order.',
    ),
  ],
  [
    'privacy',
    textPage(
      'privacy',
      'Privacy policy',
      'We keep your name and phone number only to handle your order.\n\nWe do not pass them to anyone else without your consent.',
    ),
  ],
  [
    'returns',
    textPage(
      'returns',
      'Returns',
      'You may return a product within 14 days of receiving it, unused and in its packaging.\n\nContact us to arrange a return.',
    ),
  ],
];
