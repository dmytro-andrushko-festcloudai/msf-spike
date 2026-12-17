import type { SiteLocale } from '@msf/block-schema';

/** What a new language's system pages and its 404 page say, until the owner rewrites them. The 404 heading is the dictionary's `pageNotFound` without its full stop; a test keeps them in step. */
export interface ShopTexts {
  titles: { products: string; product: string; cart: string; checkout: string; order: string };
  quantity: string;
  addToCart: string;
  notFoundBadge: string;
  notFoundHeading: string;
  notFoundSubtitle: string;
  notFoundButton: string;
  notFoundCatalog: string;
  notFoundMore: string;
  notFoundAll: string;
}

export const SHOP_TEXTS: Record<SiteLocale, ShopTexts> = {
  en: {
    titles: { products: 'Products', product: 'Product', cart: 'Cart', checkout: 'Checkout', order: 'Your order' },
    quantity: 'Quantity',
    addToCart: 'Add to cart',
    notFoundBadge: 'Navigation error',
    notFoundHeading: 'This page could not be found',
    notFoundSubtitle: 'Maybe the link is out of date, the product is sold out or the address has a typo.',
    notFoundButton: 'Back to the home page',
    notFoundCatalog: 'Go to the catalog',
    notFoundMore: 'You might also like',
    notFoundAll: 'All products →',
  },
  uk: {
    titles: { products: 'Товари', product: 'Товар', cart: 'Кошик', checkout: 'Оформлення замовлення', order: 'Ваше замовлення' }, // uk-input
    quantity: 'Кількість', // uk-input
    addToCart: 'Додати в кошик', // uk-input
    notFoundBadge: 'Помилка навігації', // uk-input
    notFoundHeading: 'Цю сторінку не знайдено', // uk-input
    notFoundSubtitle: 'Можливо, посилання застаріло, товар уже розпродано або в адресі сталася помилка.', // uk-input
    notFoundButton: 'Повернутися на головну', // uk-input
    notFoundCatalog: 'Перейти до каталогу', // uk-input
    notFoundMore: 'Можливо, вас зацікавить', // uk-input
    notFoundAll: 'Весь каталог →', // uk-input
  },
  pl: {
    titles: { products: 'Produkty', product: 'Produkt', cart: 'Koszyk', checkout: 'Zamówienie', order: 'Twoje zamówienie' },
    quantity: 'Ilość',
    addToCart: 'Dodaj do koszyka',
    notFoundBadge: 'Błąd nawigacji',
    notFoundHeading: 'Nie znaleziono tej strony',
    notFoundSubtitle: 'Być może link jest nieaktualny, produkt został wyprzedany albo w adresie jest literówka.',
    notFoundButton: 'Wróć na stronę główną',
    notFoundCatalog: 'Przejdź do katalogu',
    notFoundMore: 'Może Cię zainteresować',
    notFoundAll: 'Wszystkie produkty →',
  },
};

/** The texts of a language; one outside the closed list, or a key that names a prototype member, gets English. */
export const shopTextsOf = (locale: string): ShopTexts => (Object.hasOwn(SHOP_TEXTS, locale) ? SHOP_TEXTS[locale as SiteLocale] : SHOP_TEXTS.en);
