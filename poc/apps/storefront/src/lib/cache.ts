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
