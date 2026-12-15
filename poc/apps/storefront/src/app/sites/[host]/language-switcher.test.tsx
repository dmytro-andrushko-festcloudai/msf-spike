import { beforeEach, describe, expect, it, vi } from 'vitest';

let incoming: Record<string, string> = {};
vi.mock('next/headers', () => ({ headers: async () => new Headers(incoming) }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
vi.mock('./cart/use-cart-lines', () => ({ useCartLines: () => [] }));
const memo = new Map<string, unknown>();
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => unknown, key: string[]) => async () => {
    const k = JSON.stringify(key);
    if (!memo.has(k)) memo.set(k, await fn());
    return memo.get(k);
  },
}));

import { renderToStaticMarkup } from 'react-dom/server';
import { getData } from '../../../lib/data';
import Page from './[[...slug]]/page';
import NotFound from './not-found';
import CartPage from './cart/page';

const T = 'tenant-a';
const S = 'store-a';
const host = 'store-a.localhost';
const params = (slug?: string[]) => Promise.resolve({ host, slug }) as never;
const html = async (el: unknown) => renderToStaticMarkup((await el) as never);

const switcher = { type: 'LanguageSwitcher', props: { id: 'lang' } };

// The switcher goes into the header, which every page of the language wears.
async function putSwitcherInHeader(locale: string) {
  const d = getData();
  const draft = await d.pages.getDraft(T, S, 'home', locale);
  const content = draft.data.content.map((node: { props: { id: string; children?: unknown[] } }) =>
    node.props.id === 'site-header' ? { ...node, props: { ...node.props, children: [...(node.props.children ?? []), switcher] } } : node,
  );
  await d.pages.saveDraft(T, S, 'home', locale, { ...draft.data, content }, 'editor', 'user-a');
}

const nav = (markup: string) => /<nav id="lang"[\s\S]*?<\/nav>/.exec(markup)?.[0] ?? '';
const linksOf = (markup: string) =>
  [...nav(markup).matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map((m) => ({
    href: /href="([^"]*)"/.exec(m[1]!)![1],
    locale: /\slang="(\w+)"/.exec(` ${m[1]}`)![1],
    name: m[2],
    current: m[1]!.includes('aria-current="true"'),
  }));

const inLocale = (locale: string) => {
  memo.clear();
  incoming = { host, 'x-site-locale': locale };
};
const publishAll = () => getData().publish.create(T, S, 'user-a');

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  incoming = {};
  memo.clear();
});

describe('the language switcher on the public site', () => {
  it('links to the same page in each published language and marks the current one', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await putSwitcherInHeader('uk');
    await putSwitcherInHeader('en');
    await publishAll();

    inLocale('uk');
    expect(linksOf(await html(Page({ params: params(['about']) })))).toEqual([
      { href: '/about', locale: 'uk', name: 'Українська', current: true }, // uk-input
      { href: '/en/about', locale: 'en', name: 'English', current: false },
    ]);
    inLocale('en');
    const en = linksOf(await html(Page({ params: params(['about']) })));
    expect(en).toEqual([
      { href: '/about', locale: 'uk', name: 'Українська', current: false }, // uk-input
      { href: '/en/about', locale: 'en', name: 'English', current: true },
    ]);
  });

  it('links the home page of the other language from the home page', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await putSwitcherInHeader('uk');
    await publishAll();
    inLocale('uk');
    expect(linksOf(await html(Page({ params: params() }))).map((l) => l.href)).toEqual(['/', '/en']);
  });

  it('leads to the home page of a language that has not published this page, and never to a missing page', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await getData().locales.add(T, S, { locale: 'pl', copyFrom: true });
    await putSwitcherInHeader('uk');
    await publishAll();
    await getData().pages.remove(T, S, 'about', 'en', 'user-a');
    await publishAll();
    inLocale('uk');
    const links = linksOf(await html(Page({ params: params(['about']) })));
    expect(links.find((l) => l.locale === 'en')!.href).toBe('/en');
    expect(links.find((l) => l.locale === 'pl')!.href).toBe('/pl/about');
  });

  it('lists only the languages that are published', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await putSwitcherInHeader('uk');
    await publishAll();
    await getData().locales.add(T, S, { locale: 'pl', copyFrom: true });
    inLocale('uk');
    const markup = await html(Page({ params: params(['about']) }));
    expect(linksOf(markup).map((l) => l.locale)).toEqual(['uk', 'en']);
    expect(markup).not.toContain('Polski');
  });

  it('draws nothing while the site has one language, and is not asked for the other pages then', async () => {
    await putSwitcherInHeader('uk');
    await publishAll();
    inLocale('uk');
    expect(nav(await html(Page({ params: params(['about']) })))).toBe('');
  });

  it('on a site whose default language is English, the default one has no prefix', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await putSwitcherInHeader('uk');
    await putSwitcherInHeader('en');
    await publishAll();
    await getData().locales.setDefault(T, S, 'en');
    await publishAll();
    inLocale('en');
    expect(linksOf(await html(Page({ params: params(['about']) }))).map((l) => [l.locale, l.href])).toEqual([
      ['en', '/about'],
      ['uk', '/uk/about'],
    ]);
  });

  it('is on the 404 page too, leading to the home pages', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await getData().pages.create(T, S, { locale: 'uk', templateId: 'not-found' }, 'user-a');
    await getData().pages.create(T, S, { locale: 'en', templateId: 'not-found' }, 'user-a');
    await putSwitcherInHeader('uk');
    await putSwitcherInHeader('en');
    await publishAll();
    inLocale('en');
    expect(linksOf(await html(NotFound())).map((l) => l.href)).toEqual(['/', '/en']);
  });

  it('keeps the visitor on the cart when the other language publishes it', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await putSwitcherInHeader('uk');
    await putSwitcherInHeader('en');
    await publishAll();
    inLocale('uk');
    expect(linksOf(await html(CartPage({ params: params() }))).map((l) => l.href)).toEqual(['/cart', '/en/cart']);
  });
});
