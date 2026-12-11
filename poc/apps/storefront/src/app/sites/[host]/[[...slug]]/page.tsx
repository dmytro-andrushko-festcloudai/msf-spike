import type { Metadata } from 'next';
import { isSystemSlug } from '@msf/data';
import { notFound } from 'next/navigation';
import { cachedPublished } from '../../../../lib/cache';
import { loadPublishedPage, publishedMetadata, renderPublished } from '../../../../lib/published-page';
import { resolveSite } from '../../../../lib/site';

type Params = Promise<{ host: string; slug?: string[] }>;

async function load({ host, slug }: Awaited<Params>) {
  const site = await resolveSite(host);
  // System pages have routes of their own; the ones with a parameter must not answer without it.
  if (!site || (slug?.length ?? 0) > 1 || isSystemSlug(slug?.[0] ?? '')) return null;
  return loadPublishedPage(site.tenantId, site.storeId, slug?.[0] ?? 'home', cachedPublished);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const loaded = await load(await params);
  return loaded ? publishedMetadata(loaded) : {};
}

export default async function Page({ params }: { params: Params }) {
  const loaded = await load(await params);
  if (!loaded) notFound();
  return renderPublished(loaded);
}
