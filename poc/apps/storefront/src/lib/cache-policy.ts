import { NotFoundError, profileOf, type DeploymentProfile, type Store } from '@msf/data';
import { getData } from './data';

const CACHE_CONTROL: Record<DeploymentProfile, string> = {
  'static-edge': 'public, s-maxage=31536000, stale-while-revalidate=86400',
  'dynamic-shared': 'public, s-maxage=60, stale-while-revalidate=300',
  'dynamic-dedicated': 'public, s-maxage=60, stale-while-revalidate=300',
};

/**
 * A static site with a catalog shows prices and stock that change, so it gets the shorter shared lifetime instead of
 * a year at the edge.
 */
export function cacheControlOf(store: Pick<Store, 'serveType' | 'tier' | 'collectionId'>): string {
  const profile = profileOf(store);
  const effective = profile === 'static-edge' && store.collectionId !== '' ? 'dynamic-shared' : profile;
  return CACHE_CONTROL[effective];
}

/** CDN headers for the public pages of the store a host resolves to; null for a host no store has. */
export async function publicCacheHeaders(host: string): Promise<Record<string, string> | null> {
  const data = getData();
  const site = await data.domains.resolve(host);
  if (!site) return null;
  try {
    const store = await data.stores.get(site.tenantId, site.storeId);
    return { 'Cache-Control': cacheControlOf(store), 'Cache-Tag': `store:${store.id}` };
  } catch (e) {
    // Removed between the two reads: the page itself will answer 404.
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}
