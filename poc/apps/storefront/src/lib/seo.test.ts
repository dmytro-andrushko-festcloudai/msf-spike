import { describe, expect, it } from 'vitest';
import { buildMetadata } from './seo';

const none = { titleTemplate: '', description: '' };

describe('buildMetadata title', () => {
  it.each([
    ['Catalog', 'Coffee', none, 'Catalog | Coffee'],
    ['', 'Coffee', none, 'Coffee'],
    ['Catalog', 'Coffee', { ...none, titleTemplate: '%page_title% — store' }, 'Catalog — store'],
    ['Catalog', 'Coffee', { ...none, titleTemplate: 'Buy: %page_title%' }, 'Buy: Catalog'],
    ['', 'Coffee', { ...none, titleTemplate: '%page_title% | My brand' }, 'Coffee | My brand'],
    ['Catalog', 'Coffee', { ...none, titleTemplate: 'Brand only' }, 'Brand only'],
  ])('page %j site %j seo %j -> %j', (pageTitle, siteName, seo, expected) => {
    expect(buildMetadata({ pageTitle, siteName, seo }).title).toBe(expected);
  });

  it('treats a missing page title as empty', () => {
    expect(buildMetadata({ pageTitle: undefined, siteName: 'Coffee', seo: none }).title).toBe('Coffee');
  });
});

describe('buildMetadata description', () => {
  it('prefers the page description, then the site default, then nothing', () => {
    const seo = { ...none, description: 'Site' };
    expect(buildMetadata({ pageTitle: 'a', pageDescription: 'Page', siteName: 's', seo }).description).toBe('Page');
    expect(buildMetadata({ pageTitle: 'a', pageDescription: '', siteName: 's', seo }).description).toBe('Site');
    expect(buildMetadata({ pageTitle: 'a', siteName: 's', seo }).description).toBe('Site');
    expect(buildMetadata({ pageTitle: 'a', siteName: 's', seo: none }).description).toBeUndefined();
  });
});

describe('buildMetadata values', () => {
  it('passes long and markup-like values through unchanged', () => {
    const long = 'я'.repeat(5000) // uk-input: multi-byte characters;
    const m = buildMetadata({ pageTitle: long, pageDescription: '<b>&"</b>', siteName: 's', seo: none });
    expect(m.title).toBe(`${long} | s`);
    expect(m.description).toBe('<b>&"</b>');
  });
});
