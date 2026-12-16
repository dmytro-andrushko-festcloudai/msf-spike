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

const T = 'tenant-a';
const S = 'store-a';
const host = 'store-a.localhost';
const params = (slug?: string[]) => Promise.resolve({ host, slug }) as never;
const html = async (el: unknown) => renderToStaticMarkup((await el) as never);

const header = (extra: Record<string, unknown> = {}) => ({
  type: 'SiteHeader',
  props: { id: 'ready-header', layout: 'classic', items: [{ label: 'Shop', href: '/catalog' }], showCart: true, showLanguageSwitcher: true, ...extra },
});

// The ready header goes into the header zone, which every page of the language wears.
async function putHeader(locale: string, block = header()) {
  const d = getData();
  const draft = await d.pages.getDraft(T, S, 'home', locale);
  const content = draft.data.content.map((node: { props: { id: string; children?: unknown[] } }) =>
    node.props.id === 'site-header' ? { ...node, props: { ...node.props, children: [block] } } : node,
  );
  await d.pages.saveDraft(T, S, 'home', locale, { ...draft.data, content }, 'editor', 'user-a');
}

const inLocale = (locale: string) => {
  memo.clear();
  incoming = { host, 'x-site-locale': locale };
};
const publishAll = () => getData().publish.create(T, S, 'user-a');
const headerOf = (markup: string) => /<div id="ready-header"[\s\S]*?<\/noscript><\/div>|<div id="ready-header"[\s\S]*?<\/div><\/div>/.exec(markup)?.[0] ?? '';

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  incoming = {};
  memo.clear();
});

describe('the ready site header on the public site', () => {
  it('links its logo to the home of the language of the page, and names the site', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await putHeader('uk');
    await putHeader('en');
    await publishAll();
    const name = (await getData().stores.get(T, S)).name;

    inLocale('uk');
    const uk = headerOf(await html(Page({ params: params(['about']) })));
    expect(uk).toMatch(/<a [^>]*href="\/"[^>]*aria-label="[^"]+"/);
    expect(uk).toContain(name);
    inLocale('en');
    const en = headerOf(await html(Page({ params: params(['about']) })));
    expect(en).toMatch(/<a [^>]*href="\/en"[^>]*aria-label="[^"]+"/);
    expect(en).toContain('href="/en/cart"');
    expect(en).toContain('href="/en/catalog"');
  });

  it('lists the published languages with the same page in each, in the server HTML', async () => {
    await getData().locales.add(T, S, { locale: 'en', copyFrom: true });
    await putHeader('uk');
    await publishAll();
    await getData().locales.add(T, S, { locale: 'pl', copyFrom: true });
    inLocale('uk');
    const markup = headerOf(await html(Page({ params: params(['about']) })));
    expect(markup).toMatch(/<a href="\/en\/about" lang="en" hrefLang="en"/);
    expect(markup).not.toContain('Polski');
  });

  it('draws no language links on a site with one language, and no cart count in the HTML', async () => {
    await putHeader('uk');
    await publishAll();
    inLocale('uk');
    const markup = headerOf(await html(Page({ params: params() })));
    expect(markup).toContain('data-site-header');
    expect(markup).not.toContain('hrefLang');
    expect(markup).not.toContain('data-cart-count');
  });
});
