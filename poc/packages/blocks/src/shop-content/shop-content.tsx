import type { ReactNode } from 'react';
import type { ProductCardData } from '../product-grid/product-grid';
import { ProductGrid } from '../product-grid/product-grid';

export type ShopView = 'catalog' | 'product' | 'cart' | 'checkout' | 'order';

const PLACEHOLDERS: Record<Exclude<ShopView, 'catalog'>, string> = {
  product: 'The product the visitor opened is shown here.',
  cart: "The visitor's cart is shown here.",
  checkout: 'The checkout form is shown here.',
  order: "The visitor's order is shown here.",
};

export interface ShopContentProps {
  view: ShopView;
  products?: ProductCardData[];
  shop?: boolean;
  /** What the host renders for this view; without it the block only marks its place. */
  content?: ReactNode;
}

export function ShopContent({ view, products = [], shop, content }: ShopContentProps) {
  if (content) return <>{content}</>;
  if (view === 'catalog') return <ProductGrid collectionId="" products={products} shop={shop} limit={products.length} columns={4} />;
  return <p style={{ padding: '48px 24px', textAlign: 'center', opacity: 0.6 }}>{PLACEHOLDERS[view]}</p>;
}
