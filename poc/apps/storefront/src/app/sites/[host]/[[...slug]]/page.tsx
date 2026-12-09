import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { settingsOrDefault } from '@poc/data';
import { cachedPublished } from '../../../../lib/cache';
import { getData } from '../../../../lib/data';
import { buildMetadata } from '../../../../lib/seo';
import { renderPage } from '../../../../lib/render-page';
import { DEFAULT_LOCALE, resolveSite } from '../../../../lib/site';

type Params = Promise<{ host: string; slug?: string[] }>;

async function load({ host, slug }: Awaited<Params>) {
  const site = await resolveSite(host);
  if (!site || (slug?.length ?? 0) > 1) return null;
  const published = await cachedPublished(site.storeId, slug?.[0] ?? 'home', DEFAULT_LOCALE);
  return published ? { site, published } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const loaded = await load(await params);
  if (!loaded) return {};
  const { site, published } = loaded;
  const store = await getData().stores.get(site.tenantId, site.storeId);
  const props = (published.data.root?.props ?? {}) as Record<string, unknown>;
  return buildMetadata({
    pageTitle: typeof props.title === 'string' ? props.title : undefined,
    pageDescription: typeof props.description === 'string' ? props.description : undefined,
    siteName: store.name,
    seo: settingsOrDefault(published.settings).seo,
  });
}

export default async function Page({ params }: { params: Params }) {
  const loaded = await load(await params);
  if (!loaded) notFound();
  const { site, published } = loaded;

  const store = await getData().stores.get(site.tenantId, site.storeId);
  const products = await getData().catalog.products(store.collectionId);
  return renderPage(published.data, published.theme, (id) => (id === store.collectionId ? products : []));
}
