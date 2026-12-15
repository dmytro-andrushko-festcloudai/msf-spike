import type { ProductCardData } from './product-card';

/** What the editor shows in a list of products while the site has none, so that the block has something to look at. */
export const DEMO_CARDS: ProductCardData[] = [
  { id: 'demo-1', name: 'Sample product', price: 25 },
  { id: 'demo-2', name: 'Another product', price: 40, compareAtPrice: 55 },
  { id: 'demo-3', name: 'Third product', price: 18 },
  { id: 'demo-4', name: 'Fourth product', price: 60 },
];
