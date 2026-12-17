import { blockDefinitions, type PageData, type PageNode } from '@msf/block-schema';
import type { PageFrame } from './seed';
import { infoSections, made, type InfoSection } from './content-blocks';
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
              ? productList('products-content', { search: true, sort: true, pagination: true, columns: 3, adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } } })
              : ({ type: 'Cart', props: { id: `${slug}-content`, view: SHOP_VIEWS[slug] } } as PageNode),
          ]),
      ...frame.footer,
    ],
  };
}

/** The 404 page a language starts with when it is added without a copy of the pages. A shop adds the catalog button and a few products; a site without one links only to the home page, which every site has. */
export function notFoundPageData(frame: PageFrame, locale: string, shop = false): PageData {
  const words = shopTextsOf(locale);
  const center = { align: 'center', widthMode: 'fill' };
  const row = (id: string, children: PageNode[]) =>
    made('Stack', {
      id,
      direction: 'row',
      horizontalAlign: 'center',
      wrap: true,
      gap: '12px',
      margin: '16px 0 0',
      adaptive: { mobile: { direction: 'column', horizontalAlign: 'stretch' } },
      children,
    });
  const more = made('Stack', {
    id: 'not-found-more',
    direction: 'column',
    gap: '20px',
    maxWidth: '1080px',
    widthMode: 'fill',
    margin: '0 auto',
    padding: '24px 24px 72px',
    adaptive: { mobile: { padding: '16px 16px 48px' } },
    children: [
      made('Stack', {
        id: 'not-found-more-head',
        direction: 'row',
        widthMode: 'fill',
        horizontalAlign: 'space-between',
        verticalAlign: 'center',
        wrap: true,
        gap: '12px',
        children: [
          made('Text', { id: 'not-found-more-title', text: words.notFoundMore, variant: 'h3' }),
          made('Link', { id: 'not-found-all', text: words.notFoundAll, href: '/products' }),
        ],
      }),
      made('ProductList', { id: 'not-found-products', source: 'all', loadMore: true, pageSize: 4, columns: 4, gap: '16px', adaptive: { tablet: { columns: 2 }, mobile: { columns: 2 } } }),
    ],
  });
  return {
    root: { props: { title: words.notFoundHeading } },
    content: [
      ...frame.header,
      made('Stack', {
        id: 'not-found-section',
        as: 'section',
        direction: 'column',
        horizontalAlign: 'center',
        gap: '12px',
        maxWidth: '680px',
        widthMode: 'fill',
        margin: '0 auto',
        padding: '72px 24px 32px',
        adaptive: { mobile: { padding: '48px 16px 24px' } },
        children: [
          made('Badge', { id: 'not-found-badge', text: words.notFoundBadge, size: 'md', color: 'var(--color-text)', bgColor: 'var(--color-surface)', borderColor: 'var(--color-muted)', borderRadius: 'var(--radius-full)' }),
          made('Text', {
            id: 'not-found-code',
            text: '404',
            variant: 'body',
            ...center,
            color: 'var(--color-muted)',
            margin: '12px 0 0',
            customCss: 'font-size: clamp(5rem, 13vw, 8rem); font-weight: 700; line-height: 0.9; letter-spacing: -0.04em; opacity: 0.35;',
          }),
          made('Text', { id: 'not-found-heading', text: words.notFoundHeading, variant: 'h1', ...center }),
          made('Text', { id: 'not-found-text', text: words.notFoundSubtitle, variant: 'body', ...center, color: 'var(--color-muted)', maxWidth: '460px' }),
          row('not-found-actions', [
            made('Button', { id: 'not-found-home', label: words.notFoundButton, href: '/', variant: 'primary', size: 'lg' }),
            ...(shop ? [made('Button', { id: 'not-found-catalog', label: words.notFoundCatalog, href: '/products', variant: 'outline', size: 'lg' })] : []),
          ]),
        ],
      }),
      ...(shop ? [made('Divider', { id: 'not-found-divider', maxWidth: '680px', widthMode: 'fill', margin: '0 auto', customCss: 'opacity: 0.25;' }), more] : []),
      ...frame.footer,
    ],
  };
}

type PageBuild = (name: string, frame: PageFrame) => PageData;

const COMPANY = '[Your company name]';
const ADDRESS = '[your address]';
const EMAIL = '[your-email@example.com]';

const TERMS: InfoSection[] = [
  {
    heading: 'Who we are',
    paragraphs: [
      `This online shop is run by ${COMPANY}, ${ADDRESS}. These terms explain how ordering from us works. By placing an order you agree to them.`,
    ],
  },
  {
    heading: 'Ordering and confirmation',
    paragraphs: [
      'Choose your products, add them to the cart and fill in your contact and delivery details at checkout. When you place the order you get an order page with its number and status.',
      'We may get in touch if we need to check something about your order, for example your address or a product that turned out to be unavailable.',
    ],
  },
  {
    heading: 'Prices and availability',
    paragraphs: [
      'Prices and availability are those shown at the moment you place the order. We do our best to keep the shop up to date, but if a product has run out or a price was shown by mistake, we will tell you and you can choose to wait, pick something else or cancel.',
    ],
  },
  {
    heading: 'Payment',
    paragraphs: ['The payment methods we accept are listed on the Delivery & payment page. Your order is processed once the payment method you chose is settled.'],
    link: { text: 'Delivery & payment', href: '/delivery' },
  },
  {
    heading: 'Delivery',
    paragraphs: ['Delivery options, times and costs are described on the Delivery & payment page. Delivery times are estimates, not guarantees.'],
    link: { text: 'Delivery & payment', href: '/delivery' },
  },
  {
    heading: 'Cancelling an order',
    paragraphs: [
      'You can ask us to cancel an order until we have handed it to the carrier. Contact us as soon as possible and tell us your order number. If you have already paid, we will refund the money.',
    ],
  },
  {
    heading: 'Returns and refunds',
    paragraphs: ['You can return most products within 14 days of receiving them. How to do it, and when we refund, is explained on the Returns & refunds page.'],
    link: { text: 'Returns & refunds', href: '/returns' },
  },
  {
    heading: 'Our responsibility',
    paragraphs: [
      'We take care to describe products accurately and to deliver what you ordered. We are responsible for what the law requires us to be responsible for, and nothing in these terms limits your rights as a consumer.',
    ],
  },
  {
    heading: 'Changes to these terms',
    paragraphs: ['We may update these terms from time to time. The terms in force when you place an order are the ones that apply to that order.'],
  },
  {
    heading: 'Contact us',
    paragraphs: [`Questions about these terms or your order? Write to us at ${EMAIL} or use the contact page.`],
    link: { text: 'Contact us', href: '/contact' },
  },
];

const PRIVACY: InfoSection[] = [
  {
    heading: 'Who is responsible for your data',
    paragraphs: [`${COMPANY}, ${ADDRESS}, runs this shop and decides how the details you give us are used.`],
  },
  {
    heading: 'What we collect',
    paragraphs: [
      'When you order, we ask for your name, phone number, email, delivery address and the details of the order itself: what you bought, the amount and the delivery method.',
      'When you write to us through the contact form, we receive your name, email and the message you send.',
      'We ask only for what we need to do the job, nothing more.',
    ],
  },
  {
    heading: 'Why we use it',
    paragraphs: ['We use your details to handle and deliver your order, to contact you about it, and to answer your messages. We do not use them for anything unrelated.'],
  },
  {
    heading: 'Who can see it',
    paragraphs: [
      'Your details are seen by the people who run this shop. We share them with delivery and payment providers only as far as they need them to deliver your order or take your payment. We do not sell your data.',
    ],
  },
  {
    heading: 'How long we keep it',
    paragraphs: ['We keep your details only as long as needed to handle your order and meet our legal obligations.'],
  },
  {
    heading: 'Your rights',
    paragraphs: [
      `You can ask us what we hold about you, ask us to correct it, or ask us to delete it. Write to us at ${EMAIL} and we will answer as soon as we can. We may need to keep some details, for example when the law requires it.`,
    ],
    link: { text: 'Contact us', href: '/contact' },
  },
  {
    heading: 'Cookies and analytics',
    paragraphs: [
      'The shop uses the cookies it needs to work, such as keeping your cart. Visitor statistics (analytics) are switched on only after you agree in the cookie banner, and you can say no.',
    ],
  },
  {
    heading: 'Changes to this policy',
    paragraphs: ['If we change how we use your details, we will update this page.'],
  },
  {
    heading: 'Contact us',
    paragraphs: [`Questions about your data? Write to us at ${EMAIL}.`],
    link: { text: 'Contact us', href: '/contact' },
  },
];

const RETURNS: InfoSection[] = [
  {
    heading: 'Returning a product',
    paragraphs: ['You may return a product within 14 days of receiving it, without giving a reason.'],
  },
  {
    heading: 'Condition of the product',
    paragraphs: [
      'Please send the product back unused, in its original packaging and with everything that came with it, so that we can sell it again.',
    ],
  },
  {
    heading: 'How to start a return',
    paragraphs: [
      `1. Contact us at ${EMAIL} or through the contact page and tell us your order number and the product you want to return.`,
      '2. We will reply with the address to send it to and how to pack it.',
      '3. Send the product back and keep the proof of postage until we confirm we have received it.',
    ],
    link: { text: 'Contact us', href: '/contact' },
  },
  {
    heading: 'Your refund',
    paragraphs: [
      'We refund the price of the returned products after we receive and check them, usually within 14 days. The money goes back to the payment method you used, unless we agree on another way with you.',
      'Who pays for sending the product back is explained when you contact us.',
    ],
  },
  {
    heading: 'What cannot be returned',
    paragraphs: [
      'Some products cannot be returned for reasons of hygiene or safety, such as opened personal care items, or goods made to your order. If a product cannot be returned, its page or our message to you says so.',
    ],
  },
  {
    heading: 'Damaged or wrong product',
    paragraphs: [
      'If your order arrives damaged or you received something other than what you ordered, contact us as soon as you can with your order number and a photo. We will replace it or refund you, including the cost of sending it back.',
    ],
  },
  {
    heading: 'Need help?',
    paragraphs: ['Delivery details are on the Delivery & payment page; for anything else, get in touch.'],
    link: { text: 'Contact us', href: '/contact' },
  },
];

const infoPage =
  (slug: 'terms' | 'privacy' | 'returns', sections: InfoSection[]): PageBuild =>
  (_name, frame) => ({
    root: { props: { title: SHOP_PAGE_TITLES[slug] } },
    content: [...frame.header, infoSections(`${slug}-text`, SHOP_PAGE_TITLES[slug], sections), ...frame.footer],
  });

const titled =
  (slug: ShopPageSlug, build: PageBuild): PageBuild =>
  (name, frame) => {
    const data = build(name, frame);
    return { ...data, root: { props: { ...data.root.props, title: SHOP_PAGE_TITLES[slug] } } };
  };

/** Added once when a site gets a shop; unlike the system pages the owner may remove them. Shops that already have these pages keep what they have. */
export const SHOP_INFO_PAGES: [slug: string, build: PageBuild][] = [
  ['delivery', titled('delivery', (name, frame) => deliveryData(name, frame, true))],
  ['contact', titled('contact', contactData)],
  ['terms', infoPage('terms', TERMS)],
  ['privacy', infoPage('privacy', PRIVACY)],
  ['returns', infoPage('returns', RETURNS)],
];
