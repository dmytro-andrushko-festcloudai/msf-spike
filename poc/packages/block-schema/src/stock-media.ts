/**
 * Pictures that ship with the platform and are shared by every site. The list is closed: a page may point at one of these
 * addresses and at nothing else under `/stock/`. They live in the repository, so no tenant state exists to swap or delete.
 */
export interface StockMedia {
  id: string;
  slug: string;
  label: string;
  url: string;
  width: number;
  height: number;
  author: 'project';
  license: 'own';
  shape: 'wide' | 'square' | 'portrait';
}

const stock = (slug: string, label: string, width: number, height: number, shape: StockMedia['shape']): StockMedia => ({
  id: `stock-${slug}`,
  slug,
  label,
  url: `/stock/${slug}.svg`,
  width,
  height,
  author: 'project',
  license: 'own',
  shape,
});

export const STOCK_MEDIA: readonly StockMedia[] = [
  stock('landscape-sand', 'Sand hills', 1280, 720, 'wide'),
  stock('landscape-lake', 'Quiet lake', 1280, 720, 'wide'),
  stock('landscape-meadow', 'Green meadow', 1280, 720, 'wide'),
  stock('landscape-dusk', 'Evening hills', 1280, 720, 'wide'),
  stock('square-clay', 'Clay hills', 800, 800, 'square'),
  stock('square-sea', 'Sea shore', 800, 800, 'square'),
  stock('square-sage', 'Sage field', 800, 800, 'square'),
  stock('portrait-rose', 'Rose hills', 720, 960, 'portrait'),
  stock('portrait-slate', 'Slate hills', 720, 960, 'portrait'),
];

export const STOCK_URLS: ReadonlySet<string> = new Set(STOCK_MEDIA.map((item) => item.url));

export const stockByShape = (shape: StockMedia['shape']): StockMedia[] => STOCK_MEDIA.filter((item) => item.shape === shape);

export const isStockUrl = (value: unknown): value is string => typeof value === 'string' && STOCK_URLS.has(value);
