import { describe, expect, it } from 'vitest';
import { defaultLocaleOf } from './locale';

describe('defaultLocaleOf', () => {
  it('is the first language of the site', () => {
    expect(defaultLocaleOf({ locales: ['uk', 'en'] })).toBe('uk');
  });

  it('is English for a site with no languages listed', () => {
    expect(defaultLocaleOf({ locales: [] })).toBe('en');
  });
});
