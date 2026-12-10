import type { Metadata } from 'next';
import { settingsOrDefault } from '@msf/data';
import { getData } from './data';
import { renderPage } from './render-page';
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

// Shared by the public site and the framed /_live route, so the two render the published version identically.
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
    pageTitle: typeof props.title === 'string' ? props.title : undefined,
    pageDescription: typeof props.description === 'string' ? props.description : undefined,
    siteName: store.name,
    seo: settingsOrDefault(published.settings).seo,
  });
}

export async function renderPublished({ store, published }: PublishedPage) {
  const products = await getData().catalog.products(store.collectionId);
  return renderPage(published.data, published.theme, (id) => (id === store.collectionId ? products : []));
}
