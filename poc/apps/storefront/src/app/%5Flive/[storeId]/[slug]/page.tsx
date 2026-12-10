import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { NotFoundError } from '@msf/data';
import { getData } from '../../../../lib/data';
import { liveTokenMatches } from '../../../../lib/preview';
import { loadPublishedPage, publishedMetadata, renderPublished } from '../../../../lib/published-page';

const ROBOTS: Metadata = { robots: { index: false, follow: false } };

type Params = Promise<{ storeId: string; slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function load({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const { storeId, slug } = await params;
  const { pt } = await searchParams;
  // The proxy already answered 403 for a bad token; this guards against the page being reached any other way.
  if (!(await liveTokenMatches(storeId, slug, typeof pt === 'string' ? pt : null))) return null;
  const data = getData();
  try {
    // The live token, not a session, authorizes this read, so the owner comes from the store record.
    const tenantId = await data.stores.ownerOf(storeId);
    // Straight from the data layer: the public site's cache must not serve a framed, uncached view.
    return await loadPublishedPage(tenantId, storeId, slug, (s, sl, l) => data.pages.getPublished(s, sl, l));
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

export async function generateMetadata(props: { params: Params; searchParams: SearchParams }): Promise<Metadata> {
  const loaded = await load(props);
  return { ...(loaded ? publishedMetadata(loaded) : {}), ...ROBOTS };
}

export default async function LivePage(props: { params: Params; searchParams: SearchParams }) {
  const loaded = await load(props);
  if (!loaded) notFound();
  return renderPublished(loaded);
}
