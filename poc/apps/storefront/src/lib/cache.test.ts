import { describe, expect, it, vi } from 'vitest';
import { publishedKey, publishedTags } from './cache-keys';

describe('published cache keys', () => {
  it('differ between stores with the same slug', () => {
    expect(publishedKey('store-a', 'home', 'uk')).not.toEqual(publishedKey('store-b1', 'home', 'uk'));
    expect(publishedTags('store-a', 'home')).not.toEqual(publishedTags('store-b1', 'home'));
  });
  it('carry store and page tags', () => {
    expect(publishedTags('store-a', 'home')).toEqual(['store:store-a', 'page:store-a:home']);
  });
});

describe('cachedPublished', () => {
  it('returns the settings of the requested store only', async () => {
    vi.resetModules();
    vi.doMock('next/cache', () => ({ unstable_cache: (fn: () => unknown) => fn }));
    const getPublished = vi.fn(async (storeId: string) => ({
      data: { content: [], root: { props: {} } },
      theme: {},
      settings: { seo: { titleTemplate: `t-${storeId}`, description: '' } },
      versionId: `v-${storeId}`,
    }));
    vi.doMock('./data', () => ({ getData: () => ({ pages: { getPublished } }) }));
    const { cachedPublished } = await import('./cache');
    expect((await cachedPublished('store-a', 'home', 'uk'))?.settings.seo.titleTemplate).toBe('t-store-a');
    expect((await cachedPublished('store-b1', 'home', 'uk'))?.settings.seo.titleTemplate).toBe('t-store-b1');
  });
});
