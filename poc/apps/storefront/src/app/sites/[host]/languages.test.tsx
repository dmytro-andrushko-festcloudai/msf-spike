import { beforeEach, describe, expect, it, vi } from 'vitest';

let incoming: Record<string, string> = {};
vi.mock('next/headers', () => ({ headers: async () => new Headers(incoming) }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
let cartLines: { productId: string; name: string; price: number; quantity: number }[] = [];
vi.mock('./cart/use-cart-lines', () => ({ useCartLines: () => cartLines }));
// Remembers by key, as the real cache does, so a key without the language would mix the languages up.
const memo = new Map<string, unknown>();
vi.mock('next/cache', () => {
  return {
    unstable_cache: (fn: () => unknown, key: string[]) => async () => {
      const k = JSON.stringify(key);
      if (!memo.has(k)) memo.set(k, await fn());
      return memo.get(k);
    },
  };
});

import { renderToStaticMarkup } from 'react-dom/server';
import { htmlLang } from '../../../lib/request-locale';
import { getData } from '../../../lib/data';
import Page, { generateMetadata } from './[[...slug]]/page';
import NotFound from './not-found';
import CartPage from './cart/page';
import CheckoutPage from './checkout/page';
import OrderPage from './order/[token]/page';
import ProductsPage from './products/page';
import ProductPage from './products/[productId]/page';
import { isOrderToken, orderUrl } from './checkout/checkout-view';
import { systemMetadata } from '../../../lib/system-page';
import { GET as sitemap } from './sitemap.xml/route';

const T = 'tenant-a';
const S = 'store-a';
const host = 'store-a.localhost';
const params = (slug?: string[]) => Promise.resolve({ host, slug }) as never;
const html = async (el: unknown) => renderToStaticMarkup((await el) as never);

async function retitle(locale: string, slug: string, title: string) {
  const d = getData();
  const draft = await d.pages.getDraft(T, S, slug, locale);
  await d.pages.saveDraft(T, S, slug, locale, { ...draft.data, root: { props: { ...draft.data.root.props, title } } }, 'editor', 'user-a');
}

async function addNotFound(locale: string, text: string) {
  const d = getData();
  await d.pages.create(T, S, { locale, templateId: 'not-found' }, 'user-a');
  const draft = await d.pages.getDraft(T, S, '404', locale);
  await d.pages.saveDraft(T, S, '404', locale, JSON.parse(JSON.stringify(draft.data).replace('This page does not exist or has moved.', text)), 'editor', 'user-a');
}

const publish = () => getData().publish.create(T, S, 'user-a');
const withEnglish = (copyFrom = true) => getData().locales.add(T, S, { locale: 'en', copyFrom });

beforeEach(() => {
  cartLines = [];
  delete (globalThis as { __pocData?: unknown }).__pocData;
  incoming = {};
  memo.clear();
});

describe('the language of a page on the site', () => {
  it('is the one the proxy read from the address, and each language has its own content', async () => {
    await withEnglish();
    await retitle('uk', 'about', 'About us in Ukrainian');
    await retitle('en', 'about', 'About us');
    await publish();
    incoming = { 'x-site-locale': 'uk' };
    expect((await generateMetadata({ params: params(['about']) })).title).toContain('About us in Ukrainian');
    incoming = { 'x-site-locale': 'en' };
    expect((await generateMetadata({ params: params(['about']) })).title).toContain('About us');
    incoming = { 'x-site-locale': 'uk' };
    expect((await generateMetadata({ params: params(['about']) })).title).toContain('About us in Ukrainian');
  });

  it('keeps the languages apart through a new publish and its rollback', async () => {
    await withEnglish();
    await retitle('uk', 'about', 'About us in Ukrainian');
    await retitle('en', 'about', 'About us');
    const first = await publish();
    await retitle('en', 'about', 'About us, changed');
    await publish();
    const title = async (locale: string) => {
      memo.clear();
      incoming = { 'x-site-locale': locale };
      return (await generateMetadata({ params: params(['about']) })).title;
    };
    expect(await title('en')).toContain('About us, changed');
    expect(await title('uk')).toContain('About us in Ukrainian');
    await getData().publish.rollback(T, S, first.id, 'user-a');
    expect(await title('en')).not.toContain('changed');
    expect(await title('en')).toContain('About us');
    expect(await title('uk')).toContain('About us in Ukrainian');
  });

  it('is not replaced by another one: a page the language lacks answers 404', async () => {
    await withEnglish(false);
    await publish();
    incoming = { 'x-site-locale': 'en' };
    await expect(Page({ params: params(['about']) })).rejects.toThrow('notFound');
    incoming = { 'x-site-locale': 'uk' };
    await expect(html(Page({ params: params(['about']) }))).resolves.toEqual(expect.any(String));
  });

  it('answers 404 for a language the site does not have, instead of showing the default one', async () => {
    await publish();
    incoming = { 'x-site-locale': 'pl' };
    await expect(html(Page({ params: params(['about']) }))).resolves.toEqual(expect.any(String));
    await expect(Page({ params: params(['pl', 'about']) })).rejects.toThrow('notFound');
  });
});

describe('a site whose default language is not Ukrainian', () => {
  async function englishSite() {
    await withEnglish();
    await publish();
    await getData().locales.setDefault(T, S, 'en');
    await publish();
  }

  it('shows the home page, the cart and the sitemap without ever reading uk', async () => {
    await englishSite();
    expect(await html(Page({ params: params() }))).toEqual(expect.any(String));
    expect(await html(CartPage({ params: params() }))).toContain('Your cart is empty');
    const res = await sitemap(new Request(`http://${host}/en/sitemap.xml`, { headers: { 'x-site-sitemap': 'en' } }), { params: Promise.resolve({ host }) });
    const urls = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(String(m[1])).pathname);
    expect(urls).toContain('/');
    expect(urls).toContain('/about');
  });

  it('puts the language of the address in the page, and only a language of the closed list', async () => {
    await englishSite();
    incoming = { 'x-site-locale': 'en' };
    expect(await htmlLang()).toBe('en');
    incoming = { 'x-site-locale': 'uk' };
    expect(await htmlLang()).toBe('uk');
  });

  it('answers 404 with the 404 page of the new default language', async () => {
    await englishSite();
    await addNotFound('en', 'English 404');
    await publish();
    incoming = { host };
    expect(await html(NotFound())).toContain('English 404');
  });
});

describe('the 404 page', () => {
  const asHost = () => {
    incoming = { host };
  };

  it('is the one of the language of the address', async () => {
    await withEnglish();
    await addNotFound('uk', 'Ukrainian 404');
    await addNotFound('en', 'English 404');
    await publish();
    incoming = { host, 'x-site-locale': 'en' };
    const en = await html(NotFound());
    expect(en).toContain('English 404');
    expect(en).not.toContain('Ukrainian 404');
    incoming = { host, 'x-site-locale': 'uk' };
    expect(await html(NotFound())).toContain('Ukrainian 404');
  });

  it('falls back to the 404 page of the default language when the language has none', async () => {
    await withEnglish();
    await addNotFound('uk', 'Ukrainian 404');
    await publish();
    incoming = { host, 'x-site-locale': 'en' };
    expect(await html(NotFound())).toContain('Ukrainian 404');
  });

  it('falls back to a plain text when no language has one', async () => {
    asHost();
    const out = await html(NotFound());
    expect(out).toContain('404');
    expect(out).toContain('Цю сторінку не знайдено'); // uk-input
  });

  it('falls back to a plain text of the language of the address', async () => {
    await getData().locales.add(T, S, { locale: 'pl' });
    incoming = { host, 'x-site-locale': 'pl' };
    expect(await html(NotFound())).toContain('Nie znaleziono tej strony');
  });
});

// The links to the other languages of the ready header are the language switch, not the links of the page; they are checked on their own.
const withoutLanguageLinks = (markup: string) => markup.replace(/<a [^>]*hrefLang="[^"]*"[^>]*>/g, '');
const hrefsOf = (markup: string) => [...withoutLanguageLinks(markup).matchAll(/href="([^"]*)"/g)].map((m) => m[1]!.replaceAll('&amp;', '&'));
const pagesOf = (hrefs: string[]) => hrefs.filter((h) => h.startsWith('/') && !/^\/(media|api|block-assets|stock|_next)\b/.test(h));

describe('the system pages in another language', () => {
  const inLocale = (locale: string) => {
    memo.clear();
    incoming = { host, 'x-site-locale': locale };
  };
  const title = async (render: () => Promise<{ title?: unknown }>) => String((await render()).title);

  it('read the tree of their own language: the title and the words come from that language', async () => {
    await getData().locales.add(T, S, { locale: 'pl' });
    await publish();
    inLocale('pl');
    expect(await title(() => systemMetadata(host, 'cart'))).toContain('Koszyk');
    expect(await title(() => systemMetadata(host, 'products'))).toContain('Produkty');
    expect(await title(() => systemMetadata(host, 'checkout'))).not.toContain('Checkout');
    inLocale('uk');
    expect(await title(() => systemMetadata(host, 'cart'))).not.toContain('Koszyk');
    const product = await html(ProductPage({ params: Promise.resolve({ host, productId: 'mr-1' }) as never }));
    expect(product).not.toContain('Dodaj do koszyka');
    inLocale('pl');
    const polish = await html(ProductPage({ params: Promise.resolve({ host, productId: 'mr-1' }) as never }));
    expect(polish).toContain('Dodaj do koszyka');
    expect(polish).not.toContain('Add to cart');
  });

  it('serve the products, cart and checkout pages under the prefix of the language', async () => {
    await withEnglish();
    await publish();
    inLocale('en');
    for (const render of [() => ProductsPage({ params: params() }), () => CartPage({ params: params() }), () => CheckoutPage({ params: params() })]) {
      expect(await html(render())).toEqual(expect.any(String));
    }
  });

  it('answer 404 for a language that has not been published, never with the pages of another language', async () => {
    await withEnglish(false);
    inLocale('en');
    await expect(CartPage({ params: params() })).rejects.toThrow('notFound');
    await expect(CheckoutPage({ params: params() })).rejects.toThrow('notFound');
    await expect(ProductsPage({ params: params() })).rejects.toThrow('notFound');
    await publish();
    memo.clear();
    expect(await html(CartPage({ params: params() }))).toEqual(expect.any(String));
  });

  it('show the order of the language of the address, and the link to the order page keeps the prefix', async () => {
    await withEnglish();
    await publish();
    const order = await getData().shop.placeOrder(T, S, { name: 'Ann', phone: '+380501234567', lines: [{ productId: 'mr-1', quantity: 1 }] });
    const token = String(order.token);
    inLocale('en');
    const out = await html(OrderPage({ params: Promise.resolve({ host, token }) as never }));
    expect(out).toContain(`Order #${order.number}`);
    expect(out).not.toContain('Ann');
    expect(orderUrl('/en', token)).toBe(`/en/order/${token}`);
    expect(orderUrl('', token)).toBe(`/order/${token}`);
    expect(isOrderToken(token)).toBe(true);
    for (const bad of ['', 'a', '//evil.test', 'https://evil.test', '../x', 'a b c d e f g h', 5, null, undefined]) expect(isOrderToken(bad), String(bad)).toBe(false);
    expect(orderUrl('/en', 'a/b?c#d')).toBe('/en/order/a%2Fb%3Fc%23d');
  });

  it('say their words in the language of the address: the empty cart, the totals, the form and the order', async () => {
    await getData().locales.add(T, S, { locale: 'pl' });
    await publish();
    cartLines = [{ productId: 'mr-1', name: 'Mug', price: 5, quantity: 1 }];
    inLocale('pl');
    const cart = await html(CartPage({ params: params() }));
    for (const word of ['Razem', 'Usuń', 'Ilość', 'Złóż zamówienie']) expect(cart).toContain(word);
    expect(cart).not.toMatch(/Total|Remove|Checkout/);
    const checkout = await html(CheckoutPage({ params: params() }));
    for (const word of ['Razem', 'Imię', 'Telefon', 'Zamawiam']) expect(checkout).toContain(word);
    cartLines = [];
    expect(await html(CartPage({ params: params() }))).toContain('Twój koszyk jest pusty');
    expect(await html(CheckoutPage({ params: params() }))).toContain('Twój koszyk jest pusty');
    inLocale('uk');
    cartLines = [{ productId: 'mr-1', name: 'Mug', price: 5, quantity: 1 }];
    expect(await html(CartPage({ params: params() }))).toContain('Разом'); // uk-input
    expect(await html(CheckoutPage({ params: params() }))).toContain('Телефон'); // uk-input
    const order = await getData().shop.placeOrder(T, S, { name: 'Ann', phone: '+380501234567', lines: [{ productId: 'mr-1', quantity: 1 }] });
    const page = await html(OrderPage({ params: Promise.resolve({ host, token: String(order.token) }) as never }));
    expect(page).toContain(`Замовлення №${order.number}`); // uk-input
    expect(page).toContain('Разом'); // uk-input
  });

  it('keep the cart and checkout links, and the product links, under the prefix', async () => {
    await withEnglish();
    await publish();
    cartLines = [{ productId: 'mr-1', name: 'Mug', price: 5, quantity: 1 }];
    inLocale('en');
    const cart = await html(CartPage({ params: params() }));
    expect(hrefsOf(cart)).toContain('/en/checkout');
    expect(hrefsOf(cart)).toContain('/en/cart');
    const products = hrefsOf(await html(ProductsPage({ params: params() })));
    expect(products.filter((h) => h.startsWith('/products') || h.startsWith('/en/products')).every((h) => h.startsWith('/en/products/'))).toBe(true);
    expect(products.some((h) => h.startsWith('/en/products/'))).toBe(true);
    inLocale('uk');
    const plain = hrefsOf(await html(CartPage({ params: params() })));
    expect(plain).toContain('/checkout');
    expect(plain).toContain('/cart');
  });
});

describe('the links of a page in another language', () => {
  async function pageWithLinks() {
    await withEnglish();
    const d = getData();
    const draft = await d.pages.getDraft(T, S, 'about', 'en');
    const links = [
      { type: 'Link', props: { id: 'l-1', text: 'Contact', href: '/contact' } },
      { type: 'Link', props: { id: 'l-2', text: 'Out', href: 'https://example.com/x' } },
      { type: 'Link', props: { id: 'l-3', text: 'Up', href: '#l-1' } },
      { type: 'Button', props: { id: 'l-4', label: 'Go', href: '/' } },
    ];
    await d.pages.saveDraft(T, S, 'about', 'en', { ...draft.data, content: [...draft.data.content, ...links] } as never, 'editor', 'user-a');
    await publish();
  }

  it('get the prefix on the pages of the site, while external addresses and anchors stay', async () => {
    await pageWithLinks();
    incoming = { 'x-site-locale': 'en' };
    const hrefs = hrefsOf(await html(Page({ params: params(['about']) })));
    expect(hrefs).toEqual(expect.arrayContaining(['/en/contact', 'https://example.com/x', '#l-1', '/en']));
    expect(pagesOf(hrefs).filter((h) => !h.startsWith('/en'))).toEqual([]);
  });

  it('are the owner own words in the default language: no prefix', async () => {
    await pageWithLinks();
    incoming = {};
    const hrefs = hrefsOf(await html(Page({ params: params(['about']) })));
    expect(pagesOf(hrefs).some((h) => h.startsWith('/en'))).toBe(false);
  });

  it('lists the languages in the ready header, each with this page in it, and leaves the switch out of the prefix rule', async () => {
    await withEnglish();
    await publish();
    incoming = { 'x-site-locale': 'en' };
    const markup = await html(Page({ params: params() }));
    const language = (code: string) => new RegExp(`<a href="([^"]*)" lang="${code}" hrefLang="${code}"`).exec(markup)?.[1];
    expect(language('uk')).toBe('/');
    expect(language('en')).toBe('/en');
  });

  it('put the prefix on the header and footer of the language', async () => {
    await withEnglish();
    await publish();
    incoming = { 'x-site-locale': 'en' };
    const hrefs = hrefsOf(await html(Page({ params: params() })));
    expect(pagesOf(hrefs).length).toBeGreaterThan(0);
    expect(pagesOf(hrefs).filter((h) => !h.startsWith('/en'))).toEqual([]);
  });
});
