import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { RecordView, type BlockContext } from '@msf/blocks';
import { DEFAULT_THEME, SHOP_PAGE_TITLES, defaultLocaleOf, SHOP_VIEWS, layoutOf, settingsOrDefault, systemPageData, type Store, type SystemPageSlug } from '@msf/data';
import { cachedPublished } from './cache';
import { getData } from './data';
import { mediaMapOf } from './media-map';
import { alternatesOf, publishedMetadata } from './published-page';
import { buildMetadata } from './seo';
import { hasLanguageSwitcher, languageLinksOf } from './language-links';
import { renderPage } from './render-page';
import { contactsOf } from './site-contacts';
import { shopPageServed } from './sitemap';
import { siteShopOf } from './shop-products';
import { pathPrefix } from './locale-path';
import { requestLocale } from './request-locale';
import { resolveSite } from './site';

export async function loadShop(host: string): Promise<Store> {
  const site = await resolveSite(host);
  if (!site) notFound();
  const store = await getData().stores.get(site.tenantId, site.storeId);
  if (!store.shopEnabled) notFound();
  return store;
}

// A shop published before it had this page still answers, wearing the header and footer of its home page. Another
// language with no published home has nothing published at all, and answers 404 instead of showing a page.
async function unpublished(store: Store, slug: SystemPageSlug, locale: string) {
  const home = await cachedPublished(store.id, '', locale);
  if (!home && locale !== defaultLocaleOf(store)) notFound();
  return {
    data: systemPageData(slug, layoutOf(home?.data.content ?? []), locale),
    theme: home?.theme ?? DEFAULT_THEME,
    settings: home?.settings,
  };
}

/** `content` fills the page's `Cart`, and gets the language of the address and its prefix; `product` is what the blocks of the product page show. */
export async function renderSystemPage(
  store: Store,
  slug: SystemPageSlug,
  { content, product }: { content?: (where: { prefix: string; locale: string }) => ReactNode; product?: BlockContext['product'] } = {},
) {
  const locale = await requestLocale(store);
  const { data, theme, settings } = (await cachedPublished(store.id, slug, locale)) ?? (await unpublished(store, slug, locale));
  const view = slug === 'product' || slug === 'products' ? undefined : SHOP_VIEWS[slug];
  const sameAddress = slug === 'products' || slug === 'cart' || slug === 'checkout';
  const languages = hasLanguageSwitcher(data.content)
    ? await languageLinksOf(store, locale, sameAddress ? { slug, path: `/${slug}`, served: (code) => shopPageServed(store, slug, code) } : null)
    : undefined;
  const page = renderPage(data, theme, await siteShopOf(store), {
    locale,
    languages,
    locales: store.locales,
    product,
    site: contactsOf(settings),
    siteName: store.name,
    media: await mediaMapOf(data, store.tenantId, store.id),
    shopContent: (v) => (v === view ? content?.({ prefix: pathPrefix(locale, store), locale }) : null),
  });
  return (
    <>
      {product && <RecordView productId={product.id} />}
      {page}
    </>
  );
}

/** `path` is given for the pages search engines may index, which then name their address and their other languages. */
export async function systemMetadata(host: string, slug: SystemPageSlug, path?: string): Promise<Metadata> {
  const site = await resolveSite(host);
  if (!site) return {};
  const store = await getData().stores.get(site.tenantId, site.storeId);
  if (!store.shopEnabled) return {};
  const locale = await requestLocale(store);
  const published = await cachedPublished(store.id, slug, locale);
  const base = published
    ? publishedMetadata({ store, published, locale })
    : buildMetadata({ pageTitle: SHOP_PAGE_TITLES[slug], siteName: store.name, seo: settingsOrDefault(undefined).seo });
  if (!path) return base;
  return { ...base, alternates: await alternatesOf(store, locale, { slug, path, host: decodeURIComponent(host) }, async (_id, _slug, code) => ((await shopPageServed(store, slug, code)) ? true : null)) };
}
