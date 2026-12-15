import { t } from '@msf/blocks';
import { NOT_FOUND_SLUG, defaultLocaleOf } from '@msf/data';
import { headers } from 'next/headers';
import { cachedPublished } from '../../../lib/cache';
import { getData } from '../../../lib/data';
import { normalizeHost } from '../../../lib/host';
import { loadNotFoundPage, renderPublished } from '../../../lib/published-page';
import { requestLocale } from '../../../lib/request-locale';
import { resolveSite } from '../../../lib/site';

// A not-found boundary gets no params, so the site comes from the request.
export default async function NotFound() {
  const host = normalizeHost((await headers()).get('host'));
  const site = host ? await resolveSite(host) : null;
  const store = site ? await getData().stores.get(site.tenantId, site.storeId) : null;
  const loaded = store ? await loadNotFoundPage(store, NOT_FOUND_SLUG, cachedPublished) : null;
  if (loaded) return renderPublished(loaded);
  const locale = store ? await requestLocale(store) : 'en';
  return (
    <main lang={locale}>
      <h1>404</h1>
      <p>{t('pageNotFound', locale)}</p>
    </main>
  );
}
