import { beforeEach, describe, expect, it, vi } from 'vitest';

const published = vi.fn();
vi.mock('../../../../lib/site', () => ({
  DEFAULT_LOCALE: 'uk',
  resolveSite: async () => ({ tenantId: 't', storeId: 's1' }),
}));
vi.mock('../../../../lib/cache', () => ({ cachedPublished: (...a: unknown[]) => published(...a) }));
vi.mock('../../../../lib/data', () => ({
  getData: () => ({ stores: { get: async () => ({ name: 'Кава' }) } }),
}));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('notFound'); } }));
vi.mock('../../../../lib/render-page', () => ({ renderPage: () => null }));

const { generateMetadata } = await import('./page');
const call = (slug?: string[]) => generateMetadata({ params: Promise.resolve({ host: 'x.test', slug }) });

describe('public page generateMetadata', () => {
  beforeEach(() => published.mockReset());

  it('applies the published SEO settings', async () => {
    published.mockResolvedValue({
      data: { content: [], root: { props: { title: 'Каталог' } } },
      theme: {},
      settings: { seo: { titleTemplate: '%page_title% — магазин', description: 'Опис сайту' } },
    });
    const m = await call(['catalog']);
    expect(m.title).toBe('Каталог — магазин');
    expect(m.description).toBe('Опис сайту');
  });

  it('uses the template and falls back to the site name for an untitled page', async () => {
    published.mockResolvedValue({
      data: { content: [], root: { props: { description: 'Сторінка' } } },
      theme: {},
      settings: { seo: { titleTemplate: '%page_title% | Моя марка', description: 'Сайт' } },
    });
    const m = await call();
    expect(m.title).toBe('Кава | Моя марка');
    expect(m.description).toBe('Сторінка');
  });

  it('reads a legacy version without settings as the defaults', async () => {
    published.mockResolvedValue({ data: { content: [], root: { props: { title: 'Головна' } } }, theme: {} });
    const m = await call();
    expect(m.title).toBe('Головна | Кава');
    expect(m.description).toBeUndefined();
  });

  it('returns nothing for an unpublished page', async () => {
    published.mockResolvedValue(null);
    expect(await call(['nope'])).toEqual({});
  });
});
