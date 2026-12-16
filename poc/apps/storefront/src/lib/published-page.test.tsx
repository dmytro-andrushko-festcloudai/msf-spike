import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_THEME, type PageData } from '@msf/block-schema';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: () => unknown) => async () => fn() }));

import { getData } from './data';
import { renderPublished, type PublishedPage } from './published-page';

const T = 'tenant-a';
const S = 'store-a';

const tree = (overlay: string): PageData =>
  ({
    content: [
      { type: 'Stack', props: { id: 'site-header', as: 'header', direction: 'column', children: [{ type: 'SiteHeader', props: { id: 'site-header-block', overlay, items: [{ label: 'Shop', href: '/catalog' }] } }] } },
      { type: 'Text', props: { id: 't1', text: 'Hello' } },
    ],
    root: { props: {} },
  }) as unknown as PageData;

async function page(overlay: string, slug: string, storeId = S): Promise<string> {
  const store = { ...(await getData().stores.get(T, S)), id: storeId };
  const published = { data: tree(overlay), theme: DEFAULT_THEME, settings: undefined } as unknown as PublishedPage['published'];
  const out = await renderPublished({ store, published, locale: 'en', slug } as PublishedPage);
  return renderToStaticMarkup(createElement('div', null, out));
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('the home page and a header set to lie over the first section there', () => {
  it('lies over the section on the live home page', async () => {
    expect(await getData().pages.publishedHome(S)).toBe('home');
    expect(await page('home', 'home')).toContain('data-overlay="light"');
  });

  it('lies over the section at the address `/`, whose slug is empty', async () => {
    expect(await page('home', '')).toContain('data-overlay="light"');
  });

  it('is an ordinary header on the 404 page, which has no address', async () => {
    const store = await getData().stores.get(T, S);
    const published = { data: tree('home'), theme: DEFAULT_THEME, settings: undefined } as unknown as PublishedPage['published'];
    const out = await renderPublished({ store, published, locale: 'en' } as PublishedPage);
    expect(renderToStaticMarkup(createElement('div', null, out))).not.toContain('data-overlay');
  });

  it('stays an ordinary header on every other page of the site', async () => {
    expect(await page('home', 'about')).not.toContain('data-overlay');
    expect(await page('home', 'catalog')).not.toContain('data-overlay');
  });

  it('lies over every page with "all", home or not', async () => {
    expect(await page('all', 'about')).toContain('data-overlay="light"');
  });

  it('looks the home page up by the site being rendered, and fails closed for a site that is not there', async () => {
    await expect(page('home', 'home', 'store-other')).rejects.toThrow(/not found/);
  });
});
