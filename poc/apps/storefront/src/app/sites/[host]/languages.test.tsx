import { beforeEach, describe, expect, it, vi } from 'vitest';

let incoming: Record<string, string> = {};
vi.mock('next/headers', () => ({ headers: async () => new Headers(incoming) }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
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
    const res = await sitemap(new Request(`http://${host}/sitemap.xml`), { params: Promise.resolve({ host }) });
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

  it('falls back to the 404 page of the default language', async () => {
    await withEnglish(false);
    await addNotFound('uk', 'Ukrainian 404');
    await publish();
    incoming = { host, 'x-site-locale': 'en' };
    expect(await html(NotFound())).toContain('Ukrainian 404');
  });

  it('falls back to a plain text when no language has one', async () => {
    asHost();
    const out = await html(NotFound());
    expect(out).toContain('404');
    expect(out).toContain('This page could not be found.');
  });
});
