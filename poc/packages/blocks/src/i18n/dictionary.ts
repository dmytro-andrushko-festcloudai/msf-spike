import { PL } from './pl';
import { UK } from './uk';

const EN = {
  addToCart: 'Add to cart',
  outOfStock: 'Out of stock',
  inStock: 'In stock',
  cart: 'Cart',
  home: 'Home',
  breadcrumbs: 'Breadcrumb trail',
  language: 'Language',
  noPhoto: 'No photo',
  photo: 'Photo',
  quantity: 'Quantity',
  formName: 'Name',
  formEmail: 'Email',
  formMessage: 'Message',
  sale: 'Sale',
  addToWishlist: 'Add to wishlist',
  removeFromWishlist: 'Remove from wishlist',
  searchProducts: 'Search products',
  sortProducts: 'Sort products',
  sortDefault: 'Default order',
  sortPriceAsc: 'Price: low to high',
  sortPriceDesc: 'Price: high to low',
  sortName: 'Name',
  showMore: 'Show more',
  showing: 'Showing {shown} of {total}',
  nothingFound: 'Nothing found',
  noProducts: 'No products yet',
  noRecent: 'You have not viewed any products yet',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  pageOf: 'Page {page} of {pages}',
  cartPlaceholder: 'The cart is shown here.',
  checkoutPlaceholder: 'The checkout form is shown here.',
  orderPlaceholder: 'The order is shown here.',
  pageNotFound: 'This page could not be found.',
  formThanks: 'Thank you! We will get in touch.',
  cartEmpty: 'Your cart is empty',
  remove: 'Remove',
  total: 'Total',
  checkout: 'Checkout',
  phone: 'Phone',
  placeOrder: 'Place order',
  orderPlaced: 'Order placed. Opening it…',
  orderFailed: 'The order was not placed.',
  orderFailedConnection: 'The order was not placed. Check the connection and try again.',
  orderNumber: 'Order #{number}',
  consentTitle: 'Cookies',
  consentText: 'We use analytics and advertising tools to see how the site is used. They start only if you accept. If you decline, nothing is loaded.',
  accept: 'Accept',
  decline: 'Decline',
  cookieSettings: 'Cookie settings',
} as const;

export type MessageKey = keyof typeof EN;
export type Locale = string;
export type Messages = Record<MessageKey, string>;

/** The languages a site can have are complete; any other one lists only what it has translated and falls back to English. */
export const DICTIONARY: { en: Messages; uk: Messages; pl: Messages } & Record<Locale, Partial<Messages>> = { en: EN, uk: UK, pl: PL };
