import type { SiteLocale } from '@msf/block-schema';

/** What a new language's system pages and its 404 page say, until the owner rewrites them. The 404 text is the dictionary's `pageNotFound`; a test keeps them in step. */
export interface ShopTexts {
  titles: { products: string; product: string; cart: string; checkout: string; order: string };
  quantity: string;
  addToCart: string;
  notFoundHeading: string;
  notFoundText: string;
  notFoundButton: string;
}

export const SHOP_TEXTS: Record<SiteLocale, ShopTexts> = {
  en: {
    titles: { products: 'Products', product: 'Product', cart: 'Cart', checkout: 'Checkout', order: 'Your order' },
    quantity: 'Quantity',
    addToCart: 'Add to cart',
    notFoundHeading: '404',
    notFoundText: 'This page could not be found.',
    notFoundButton: 'Back to the home page',
  },
  uk: {
    titles: { products: 'Товари', product: 'Товар', cart: 'Кошик', checkout: 'Оформлення замовлення', order: 'Ваше замовлення' }, // uk-input
    quantity: 'Кількість', // uk-input
    addToCart: 'Додати в кошик', // uk-input
    notFoundHeading: '404',
    notFoundText: 'Цю сторінку не знайдено.', // uk-input
    notFoundButton: 'Повернутися на головну', // uk-input
  },
  pl: {
    titles: { products: 'Produkty', product: 'Produkt', cart: 'Koszyk', checkout: 'Zamówienie', order: 'Twoje zamówienie' },
    quantity: 'Ilość',
    addToCart: 'Dodaj do koszyka',
    notFoundHeading: '404',
    notFoundText: 'Nie znaleziono tej strony.',
    notFoundButton: 'Wróć na stronę główną',
  },
};

/** The texts of a language; one outside the closed list, or a key that names a prototype member, gets English. */
export const shopTextsOf = (locale: string): ShopTexts => (Object.hasOwn(SHOP_TEXTS, locale) ? SHOP_TEXTS[locale as SiteLocale] : SHOP_TEXTS.en);
