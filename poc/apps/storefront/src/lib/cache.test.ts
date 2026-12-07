import { describe, expect, it } from 'vitest';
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
