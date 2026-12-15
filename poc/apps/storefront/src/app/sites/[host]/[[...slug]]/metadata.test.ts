import { beforeEach, describe, expect, it, vi } from 'vitest';

const published = vi.fn();
vi.mock('../../../../lib/site', () => ({
  resolveSite: async () => ({ tenantId: 't', storeId: 's1' }),
}));
vi.mock('../../../../lib/cache', () => ({ cachedPublished: (...a: unknown[]) => published(...a) }));
vi.mock('../../../../lib/data', () => ({
  getData: () => ({ stores: { get: async () => ({ name: 'Coffee', locales: ['uk'] }) }, pages: { publishedHome: async () => 'home' } }),
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('notFound'); } }));
vi.mock('../../../../lib/render-page', () => ({ renderPage: () => null }));

const { generateMetadata } = await import('./page');
const call = (slug?: string[]) => generateMetadata({ params: Promise.resolve({ host: 'x.test', slug }) });

describe('public page generateMetadata', () => {
  beforeEach(() => published.mockReset());

  it('applies the published SEO settings', async () => {
    published.mockResolvedValue({
      data: { content: [], root: { props: { title: 'Catalog' } } },
      theme: {},
      settings: { seo: { titleTemplate: '%page_title% — store', description: 'Site description' } },
    });
    const m = await call(['catalog']);
    expect(m.title).toBe('Catalog — store');
    expect(m.description).toBe('Site description');
  });

  it('uses the template and falls back to the site name for an untitled page', async () => {
    published.mockResolvedValue({
      data: { content: [], root: { props: { description: 'Page' } } },
      theme: {},
      settings: { seo: { titleTemplate: '%page_title% | My brand', description: 'Site' } },
    });
    const m = await call();
    expect(m.title).toBe('Coffee | My brand');
    expect(m.description).toBe('Page');
  });

  it('reads a legacy version without settings as the defaults', async () => {
    published.mockResolvedValue({ data: { content: [], root: { props: { title: 'Home' } } }, theme: {} });
    const m = await call();
    expect(m.title).toBe('Home | Coffee');
    expect(m.description).toBeUndefined();
  });

  it('returns nothing for an unpublished page', async () => {
    published.mockResolvedValue(null);
    expect(await call(['nope'])).toEqual({});
  });
});
