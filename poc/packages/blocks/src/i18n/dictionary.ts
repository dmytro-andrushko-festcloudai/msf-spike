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
  formThanks: 'Thank you! We will get in touch.',
} as const;

export type MessageKey = keyof typeof EN;
export type Locale = string;
export type Messages = Record<MessageKey, string>;

/** English is complete; another language lists only what it has translated and falls back to English for the rest. */
export const DICTIONARY: { en: Messages } & Record<Locale, Partial<Messages>> = { en: EN };
