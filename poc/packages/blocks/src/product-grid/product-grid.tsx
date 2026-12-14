import type { CSSProperties } from 'react';
import { isSafeHref } from '../link';
import { AddToCart } from '../shop/add-to-cart';
import styles from './product-grid.module.css';

/** The fields a product card shows; the host's product type only has to be assignable to it. */
export interface ProductCardData {
  id: string;
  name: string;
  price: number;
  compareAtPrice?: number;
  imageUrl?: string;
  stock?: number;
}

export interface ProductGridProps {
  collectionId: string;
  limit: number;
  columns: 2 | 3 | 4;
  products?: ProductCardData[];
  /** A site with a catalog links each card to its product page and enables add to cart. */
  shop?: boolean;
  locale?: string;
}

export function ProductGrid({ limit, columns, products = [], shop = false, locale }: ProductGridProps) {
  const style = { '--columns': columns } as CSSProperties;
  return (
    <section className={styles.grid} style={style}>
      {products.slice(0, limit).map((p) => (
        <article key={p.id} className={styles.card}>
          {isSafeHref(p.imageUrl) && <img className={styles.image} src={p.imageUrl} alt={p.name} />}
          <h3 className={styles.name}>
            {shop ? (
              <a className={styles.link} href={`/products/${encodeURIComponent(p.id)}`}>
                {p.name}
              </a>
            ) : (
              p.name
            )}
          </h3>
          <p className={styles.price}>
            {p.price.toFixed(2)}
            {p.compareAtPrice !== undefined && p.compareAtPrice > p.price && <s className={styles.compareAt}>{p.compareAtPrice.toFixed(2)}</s>}
          </p>
          <AddToCart product={p} enabled={shop && p.stock !== 0} locale={locale} />
        </article>
      ))}
    </section>
  );
}
