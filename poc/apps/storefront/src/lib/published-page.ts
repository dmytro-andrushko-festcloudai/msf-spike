import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { DEFAULT_THEME, defaultLocaleOf, layoutOf, notFoundPageData, settingsOrDefault } from '@msf/data';
import { getData } from './data';
import { mediaMapOf } from './media-map';
import { listsLanguages, languageLinksOf } from './language-links';
import { renderPage, usesHomeOverlay } from './render-page';
import { contactsOf } from './site-contacts';
import { siteShopOf } from './shop-products';
import { requestLocale } from './request-locale';
import { buildMetadata, pageAlternates, publishedLocalesOf, siteOrigin } from './seo';

type Data = ReturnType<typeof getData>;
type Store = Awaited<ReturnType<Data['stores']['get']>>;
type Published = NonNullable<Awaited<ReturnType<Data['pages']['getPublished']>>>;
export type PublishedFetcher = (storeId: string, slug: string, locale: string) => Promise<Published | null>;
export interface PublishedPage {
  store: Store;
  published: Published;
  /** The language the page was read in, which is the one it is shown in. */
  locale: string;
  /** The address asked for; absent for the 404 page, which has no address of its own in other languages. */
  slug?: string;
}

export async function loadPublishedPage(
  tenantId: string,
  storeId: string,
  slug: string,
  fetchPublished: PublishedFetcher,
): Promise<PublishedPage | null> {
  const store = await getData().stores.get(tenantId, storeId);
  const locale = await requestLocale(store);
  const published = await fetchPublished(storeId, slug, locale);
  return published ? { store, published, locale, slug } : null;
}

/** The 404 page of the language of the address, else the one of the default language; never another language's. */
export async function loadNotFoundPage(store: Store, slug: string, fetchPublished: PublishedFetcher): Promise<PublishedPage | null> {
  const locale = await requestLocale(store);
  const own = await fetchPublished(store.id, slug, locale);
  if (own) return { store, published: own, locale };
  const fallback = defaultLocaleOf(store);
  if (fallback === locale) return null;
  const published = await fetchPublished(store.id, slug, fallback);
  return published ? { store, published, locale: fallback } : null;
}

/**
 * What a site without a 404 page of its own shows: the standard one, in the header, footer and theme of the live home
 * page. Nothing but the live version of this site is read, so no draft or other site's data can reach it.
 */
export async function fallbackNotFoundPage(store: Store, fetchPublished: PublishedFetcher): Promise<PublishedPage> {
  const wanted = await requestLocale(store);
  const own = await fetchPublished(store.id, '', wanted);
  const home = own ?? (await fetchPublished(store.id, '', defaultLocaleOf(store)));
  // The words are the visitor's language; the header and footer come from a language the site is live in, and so do their links.
  const locale = own ? wanted : defaultLocaleOf(store);
  const frame = home ? layoutOf(home.data.content) : { header: [], footer: [] };
  const published = { settings: undefined, versionId: '', ...home, theme: home?.theme ?? DEFAULT_THEME, data: notFoundPageData(frame, wanted, store.shopEnabled === true) } as Published;
  return { store, published, locale };
}

export function publishedMetadata({ store, published }: PublishedPage): Metadata {
  const props = (published.data.root?.props ?? {}) as Record<string, unknown>;
  return buildMetadata({
    pageTitle: [props.seoTitle, props.title].find((value): value is string => typeof value === 'string' && value.trim() !== ''),
    pageDescription: typeof props.description === 'string' ? props.description : undefined,
    siteName: store.name,
    seo: settingsOrDefault(published.settings).seo,
  });
}

export async function renderPublished({ store, published, locale, slug }: PublishedPage) {
  let languages;
  const wantsHome = usesHomeOverlay(published.data.content);
  const liveHome = listsLanguages(published.data.content) || wantsHome ? await getData().pages.publishedHome(store.id) : null;
  if (listsLanguages(published.data.content)) {
    // The home page has one address, `/`, whichever way it was reached.
    const name = slug === liveHome ? '' : slug;
    languages = await languageLinksOf(store, locale, name === undefined ? null : { slug: name, path: name ? `/${name}` : '/' });
  }
  return renderPage(published.data, published.theme, await siteShopOf(store), {
    locale,
    languages,
    // The address `/` has the empty slug and always serves the live home page.
    home: wantsHome && slug !== undefined && (slug === '' || slug === liveHome),
    locales: store.locales,
    media: await mediaMapOf(published.data, store.tenantId, store.id),
    site: contactsOf(published.settings),
    siteName: store.name,
  });
}

/**
 * The canonical address of a page, and its address in the other languages it is published in. The origin comes from
 * the request's host only when that is a well formed host; otherwise it is the host the site was resolved by.
 */
export async function alternatesOf(
  store: Store,
  locale: string,
  { slug, path, host }: { slug: string; path: string; host: string },
  fetchPublished: (storeId: string, slug: string, locale: string) => Promise<unknown>,
): Promise<NonNullable<Metadata['alternates']>> {
  const incoming = await headers();
  const origin = siteOrigin(incoming.get('x-forwarded-proto'), host);
  const published = await publishedLocalesOf(store, slug, fetchPublished);
  return pageAlternates({ origin, site: store, locale, path, published });
}
