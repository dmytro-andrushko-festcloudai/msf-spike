import { createContext, createElement, use, type ReactNode } from 'react';

/** The product a product page is about; every block on the page reads it. Plain data, so it can reach client components. */
export interface ProductContext {
  id: string;
  name: string;
  price: number;
  currency: string;
  compareAtPrice?: number;
  description: string;
  sku: string;
  /** Units left; absent when stock is not tracked. */
  stock?: number;
  images: string[];
}

export interface ProductSource extends Partial<Omit<ProductContext, 'id' | 'name' | 'price'>> {
  id: string;
  name: string;
  price: number;
  imageUrl?: string;
}

export function toProductContext(p: ProductSource): ProductContext {
  const { id, name, price, compareAtPrice, stock, imageUrl } = p;
  return {
    id,
    name,
    price,
    currency: p.currency ?? 'UAH',
    ...(compareAtPrice === undefined ? {} : { compareAtPrice }),
    ...(stock === undefined ? {} : { stock }),
    description: p.description ?? '',
    sku: p.sku ?? '',
    images: p.images?.length ? p.images : imageUrl ? [imageUrl] : [],
  };
}

/** Shown in the editor of a shop that has no products yet. */
export const DEMO_PRODUCT: ProductContext = {
  id: 'demo',
  name: 'Demo product',
  price: 100,
  currency: 'UAH',
  compareAtPrice: 120,
  description: 'The description of the product is shown here.',
  sku: 'DEMO-001',
  stock: 5,
  images: [],
};

const Context = createContext<ProductContext | undefined>(undefined);

export function ProductContextProvider({ product, children }: { product: ProductContext; children?: ReactNode }) {
  return createElement(Context, { value: product }, children);
}

export const useProduct = (): ProductContext | undefined => use(Context);
