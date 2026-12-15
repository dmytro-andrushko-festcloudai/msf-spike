import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { RecordView, type BlockContext } from '@msf/blocks';
import { DEFAULT_THEME, SHOP_PAGE_TITLES, SHOP_VIEWS, layoutOf, settingsOrDefault, systemPageData, type Store, type SystemPageSlug } from '@msf/data';
import { cachedPublished } from './cache';
import { getData } from './data';
import { mediaMapOf } from './media-map';
import { publishedMetadata } from './published-page';
import { buildMetadata } from './seo';
import { renderPage } from './render-page';
import { siteShopOf } from './shop-products';
import { requestLocale } from './request-locale';
import { resolveSite } from './site';

export async function loadShop(host: string): Promise<Store> {
  const site = await resolveSite(host);
  if (!site) notFound();
  const store = await getData().stores.get(site.tenantId, site.storeId);
  if (!store.shopEnabled) notFound();
  return store;
}

// A shop published before it had this page still answers, wearing the header and footer of its home page.
async function unpublished(store: Store, slug: SystemPageSlug, locale: string) {
  const home = await cachedPublished(store.id, '', locale);
  const frame = layoutOf(home?.data.content ?? []);
  return {
    data: systemPageData(slug, frame),
    theme: home?.theme ?? DEFAULT_THEME,
  };
}

/** `content` fills the page's `Cart`; `product` is what the blocks of the product page show. */
export async function renderSystemPage(
  store: Store,
  slug: SystemPageSlug,
  { content, product }: { content?: ReactNode; product?: BlockContext['product'] } = {},
) {
  const locale = await requestLocale(store);
  const { data, theme } = (await cachedPublished(store.id, slug, locale)) ?? (await unpublished(store, slug, locale));
  const view = slug === 'product' || slug === 'products' ? undefined : SHOP_VIEWS[slug];
  const page = renderPage(data, theme, await siteShopOf(store), {
    locale,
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
  const locale = await requestLocale(store);
  const published = await cachedPublished(store.id, slug, locale);
  if (published) return publishedMetadata({ store, published, locale });
  return buildMetadata({ pageTitle: SHOP_PAGE_TITLES[slug], siteName: store.name, seo: settingsOrDefault(undefined).seo });
}
