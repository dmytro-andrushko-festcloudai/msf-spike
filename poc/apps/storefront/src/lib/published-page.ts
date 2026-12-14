import type { Metadata } from 'next';
import { defaultLocaleOf, settingsOrDefault } from '@msf/data';
import { getData } from './data';
import { mediaMapOf } from './media-map';
import { renderPage } from './render-page';
import { siteShopOf } from './shop-products';
import { buildMetadata } from './seo';
import { DEFAULT_LOCALE } from './site';

type Data = ReturnType<typeof getData>;
type Store = Awaited<ReturnType<Data['stores']['get']>>;
type Published = NonNullable<Awaited<ReturnType<Data['pages']['getPublished']>>>;
export type PublishedFetcher = (storeId: string, slug: string, locale: string) => Promise<Published | null>;
export interface PublishedPage {
  store: Store;
  published: Published;
}

export async function loadPublishedPage(
  tenantId: string,
  storeId: string,
  slug: string,
  fetchPublished: PublishedFetcher,
): Promise<PublishedPage | null> {
  const published = await fetchPublished(storeId, slug, DEFAULT_LOCALE);
  if (!published) return null;
  return { store: await getData().stores.get(tenantId, storeId), published };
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

export async function renderPublished({ store, published }: PublishedPage) {
  return renderPage(published.data, published.theme, await siteShopOf(store), {
    locale: defaultLocaleOf(store),
    media: await mediaMapOf(published.data, store.tenantId, store.id),
  });
}
