import type { ReactNode } from 'react';
import type { ProductCardData } from '../product-list/product-card';
import { ProductList } from '../product-list/product-list';

export type ShopView = 'catalog' | 'cart' | 'checkout' | 'order';

const PLACEHOLDERS: Record<Exclude<ShopView, 'catalog'>, string> = {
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
  locale?: string;
}

export function ShopContent({ view, products = [], shop, content, locale }: ShopContentProps) {
  if (content) return <>{content}</>;
  if (view === 'catalog') return <ProductList id="catalog" products={products} shop={shop} locale={locale} />;
  return <p style={{ padding: '48px 24px', textAlign: 'center', opacity: 0.6 }}>{PLACEHOLDERS[view]}</p>;
}
