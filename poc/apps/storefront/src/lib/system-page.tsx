import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { RecordView, type BlockContext } from '@msf/blocks';
import { DEFAULT_THEME, SHOP_PAGE_TITLES, defaultLocaleOf, SHOP_VIEWS, settingsOrDefault, systemPageData, type Store, type SystemPageSlug } from '@msf/data';
import { cachedPublished } from './cache';
import { getData } from './data';
import { mediaMapOf } from './media-map';
import { publishedMetadata } from './published-page';
import { buildMetadata } from './seo';
import { renderPage } from './render-page';
import { siteShopOf } from './shop-products';
import { DEFAULT_LOCALE, resolveSite } from './site';

export async function loadShop(host: string): Promise<Store> {
  const site = await resolveSite(host);
  if (!site) notFound();
  const store = await getData().stores.get(site.tenantId, site.storeId);
  if (!store.shopEnabled) notFound();
  return store;
}

// A shop published before it had this page still answers, wearing the header and footer of its home page.
async function unpublished(store: Store, slug: SystemPageSlug) {
  const home = await cachedPublished(store.id, '', DEFAULT_LOCALE);
  const blocks = (type: 'Header' | 'Footer') => (home?.data.content ?? []).filter((b) => b.type === type);
  return {
    data: systemPageData(slug, { header: blocks('Header'), footer: blocks('Footer') }),
    theme: home?.theme ?? DEFAULT_THEME,
  };
}

/** `content` fills the page's `Cart`; `product` is what the blocks of the product page show. */
export async function renderSystemPage(
  store: Store,
  slug: SystemPageSlug,
  { content, product }: { content?: ReactNode; product?: BlockContext['product'] } = {},
) {
  const { data, theme } = (await cachedPublished(store.id, slug, DEFAULT_LOCALE)) ?? (await unpublished(store, slug));
  const view = slug === 'product' || slug === 'products' ? undefined : SHOP_VIEWS[slug];
  const page = renderPage(data, theme, await siteShopOf(store), {
    locale: defaultLocaleOf(store),
    product,
    media: await mediaMapOf(data, store.tenantId, store.id),
    shopContent: (v) => (v === view ? content : null),
  });
  return (
    <>
      {product && <RecordView productId={product.id} />}
      {page}
    </>
  );
}

export async function systemMetadata(host: string, slug: SystemPageSlug): Promise<Metadata> {
  const site = await resolveSite(host);
  if (!site) return {};
  const store = await getData().stores.get(site.tenantId, site.storeId);
  if (!store.shopEnabled) return {};
  const published = await cachedPublished(store.id, slug, DEFAULT_LOCALE);
  if (published) return publishedMetadata({ store, published });
  return buildMetadata({ pageTitle: SHOP_PAGE_TITLES[slug], siteName: store.name, seo: settingsOrDefault(undefined).seo });
}
