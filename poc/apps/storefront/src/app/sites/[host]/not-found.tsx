import { NOT_FOUND_SLUG } from '@msf/data';
import { headers } from 'next/headers';
import { cachedPublished } from '../../../lib/cache';
import { getData } from '../../../lib/data';
import { normalizeHost } from '../../../lib/host';
import { fallbackNotFoundPage, loadNotFoundPage, renderPublished } from '../../../lib/published-page';
import { resolveSite } from '../../../lib/site';

// A not-found boundary gets no params, so the site comes from the request.
export default async function NotFound() {
  const host = normalizeHost((await headers()).get('host'));
  const site = host ? await resolveSite(host) : null;
  const store = site ? await getData().stores.get(site.tenantId, site.storeId) : null;
  if (!store) return <main lang="en"><h1>404</h1></main>;
  const loaded = (await loadNotFoundPage(store, NOT_FOUND_SLUG, cachedPublished)) ?? (await fallbackNotFoundPage(store, cachedPublished));
  return renderPublished(loaded);
}
