import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageData } from '@msf/block-schema';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: () => unknown) => async () => fn() }));
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
vi.mock('../../../../lib/preview', () => ({ previewTokenMatches: async () => true }));

import { getData } from '../../../../lib/data';
import PreviewPage from './page';

const T = 'tenant-a';
const S = 'store-a';

const tree = (): PageData =>
  ({
    content: [
      { type: 'Stack', props: { id: 'site-header', as: 'header', direction: 'column', children: [{ type: 'SiteHeader', props: { id: 'site-header-block', overlay: 'home', items: [{ label: 'Shop', href: '/catalog' }] } }] } },
      { type: 'Text', props: { id: 't1', text: 'Hello' } },
    ],
    root: { props: {} },
  }) as unknown as PageData;

async function preview(slug: string, storeId = S) {
  const out = await PreviewPage({ params: Promise.resolve({ storeId, slug }), searchParams: Promise.resolve({}) });
  return renderToStaticMarkup(createElement('div', null, out));
}

beforeEach(async () => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  const pages = getData().pages;
  await pages.saveDraft(T, S, 'home', 'uk', tree(), 'editor');
  await pages.saveDraft(T, S, 'about', 'uk', tree(), 'editor');
});

describe('the preview of a page with a header set to lie over the first section on the home page', () => {
  it('lies over the section on the draft home page and not on another page', async () => {
    expect(await preview('home')).toContain('data-overlay="light"');
    expect(await preview('about')).not.toContain('data-overlay');
  });

  it('follows the draft home page, so a page made home shows it', async () => {
    await getData().pages.setHome(T, S, 'about');
    expect(await preview('about')).toContain('data-overlay="light"');
    expect(await preview('home')).not.toContain('data-overlay');
  });

  it('does not reach into another site: the owner of the store given is the one asked', async () => {
    await expect(preview('home', 'store-other')).rejects.toThrow();
  });
});
