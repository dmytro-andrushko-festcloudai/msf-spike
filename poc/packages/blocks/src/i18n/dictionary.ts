const EN = {
  addToCart: 'Add to cart',
  outOfStock: 'Out of stock',
  inStock: 'In stock',
  cart: 'Cart',
  home: 'Home',
  breadcrumbs: 'Breadcrumb trail',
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
} as const;

export type MessageKey = keyof typeof EN;
export type Locale = string;
export type Messages = Record<MessageKey, string>;

/** English is complete; another language lists only what it has translated and falls back to English for the rest. */
export const DICTIONARY: { en: Messages } & Record<Locale, Partial<Messages>> = { en: EN };
