import { NOT_FOUND_SLUG } from '@msf/data';
import { headers } from 'next/headers';
import { cachedPublished } from '../../../lib/cache';
import { normalizeHost } from '../../../lib/host';
import { loadPublishedPage, renderPublished } from '../../../lib/published-page';
import { resolveSite } from '../../../lib/site';

// A not-found boundary gets no params, so the site comes from the request.
export default async function NotFound() {
  const host = normalizeHost((await headers()).get('host'));
  const site = host ? await resolveSite(host) : null;
  const loaded = site ? await loadPublishedPage(site.tenantId, site.storeId, NOT_FOUND_SLUG, cachedPublished) : null;
  if (loaded) return renderPublished(loaded);
  return (
    <main>
      <h1>404</h1>
      <p>This page could not be found.</p>
    </main>
  );
}
