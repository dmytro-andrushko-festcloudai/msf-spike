import { createElement, type ComponentType, type ReactNode } from 'react';
import type { ProductContext } from './context';
import styles from './product.module.css';

type WithProduct = { product?: ProductContext };

const aligned = (base: string | undefined, align: string) => `${base} ${align === 'center' ? styles.center : ''}`;

export function ProductTitle({ product, tag, align, color }: WithProduct & { tag: 'h1' | 'h2'; align: string; color?: string }) {
  if (!product) return null;
  return createElement(tag === 'h2' ? 'h2' : 'h1', { className: aligned(styles.title, align), style: color ? { color } : undefined }, product.name);
}

export function ProductPrice({ product, showCompareAt, color }: WithProduct & { showCompareAt: boolean; color?: string }) {
  if (!product) return null;
  const old = showCompareAt && (product.compareAtPrice ?? 0) > product.price ? product.compareAtPrice : undefined;
  return (
    <p className={styles.price} style={color ? { color } : undefined}>
      {product.price.toFixed(2)}
      {old !== undefined && <s className={styles.compareAt}>{old.toFixed(2)}</s>}
    </p>
  );
}

export function ProductDescription({ product, align }: WithProduct & { align: string }) {
  if (!product) return null;
  return <p className={aligned(styles.description, align)}>{product.description}</p>;
}

export function StockStatus({ product, inStockText, outOfStockText }: WithProduct & { inStockText: string; outOfStockText: string }) {
  if (!product) return null;
  const soldOut = product.stock === 0;
  return <p className={`${styles.status} ${soldOut ? styles.soldOut : ''}`}>{soldOut ? outOfStockText : inStockText}</p>;
}

export function ProductMeta({ product, label }: WithProduct & { label: string }) {
  if (!product?.sku) return null;
  return (
    <p className={styles.meta}>
      {label}: {product.sku}
    </p>
  );
}

// In Puck a slot is a component; outside it (tests, plain React) it is ordinary nodes.
type Slot = ReactNode | ComponentType<Record<string, unknown>>;

export function ProductSection({ layout, media, children, editor }: { layout: string; media?: Slot; children?: Slot; editor?: boolean }) {
  const column = (slot: Slot) => {
    const props = { className: styles.column, ...(editor ? { minEmptyHeight: 64 } : {}) };
    return typeof slot === 'function' ? createElement(slot as ComponentType<Record<string, unknown>>, props) : <div className={styles.column}>{slot as ReactNode}</div>;
  };
  return (
    <section className={`${styles.section} ${layout === '1-column' ? styles.oneColumn : ''}`}>
      {column(media)}
      {column(children)}
    </section>
  );
}
