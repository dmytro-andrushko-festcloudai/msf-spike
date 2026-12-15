import type { Metadata } from 'next';
import { isSystemSlug, NOT_FOUND_SLUG } from '@msf/data';
import { notFound } from 'next/navigation';
import { cachedPublished } from '../../../../lib/cache';
import { alternatesOf, loadPublishedPage, publishedMetadata, renderPublished } from '../../../../lib/published-page';
import { resolveSite } from '../../../../lib/site';

type Params = Promise<{ host: string; slug?: string[] }>;

async function load({ host, slug }: Awaited<Params>) {
  const site = await resolveSite(host);
  // System pages have routes of their own; the ones with a parameter must not answer without it.
  // The 404 page is shown by not-found.tsx, so its own address answers 404 too.
  if (!site || (slug?.length ?? 0) > 1 || isSystemSlug(slug?.[0] ?? '') || slug?.[0] === NOT_FOUND_SLUG) return null;
  return loadPublishedPage(site.tenantId, site.storeId, slug?.[0] ?? '', cachedPublished);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const loaded = await load(await params);
  if (!loaded) return {};
  const { host, slug } = await params;
  const name = slug?.[0] ?? '';
  const alternates = await alternatesOf(loaded.store, loaded.locale, { slug: name, path: name ? `/${name}` : '/', host: decodeURIComponent(host) }, cachedPublished);
  return { ...publishedMetadata(loaded), alternates };
}

export default async function Page({ params }: { params: Params }) {
  const loaded = await load(await params);
  if (!loaded) notFound();
  return renderPublished(loaded);
}
