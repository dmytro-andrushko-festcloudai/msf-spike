import { unstable_cache } from 'next/cache';
import { getData } from './data';
import { publishedKey, publishedTags } from './cache-keys';

export function cachedPublished(storeId: string, slug: string, locale: string) {
  return unstable_cache(
    () => getData().pages.getPublished(storeId, slug, locale),
    publishedKey(storeId, slug, locale),
    { tags: publishedTags(storeId, slug) },
  )();
}

/** The settings of the live version; read by the layout of every page of a site, so it is cached and dropped with the site's tag. */
export function cachedLiveSettings(storeId: string) {
  return unstable_cache(() => getData().pages.getLiveSettings(storeId), ['live-settings', storeId], { tags: [`store:${storeId}`] })();
}
