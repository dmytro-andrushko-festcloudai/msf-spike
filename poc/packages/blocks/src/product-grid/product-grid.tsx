import type { CSSProperties } from 'react';
import { isSafeHref } from '../link';
import styles from './product-grid.module.css';

/** The fields a product card shows; the host's product type only has to be assignable to it. */
export interface ProductCardData {
  id: string;
  name: string;
  price: number;
  imageUrl?: string;
}

export interface ProductGridProps {
  collectionId: string;
  limit: number;
  columns: 2 | 3 | 4;
  products?: ProductCardData[];
}

export function ProductGrid({ limit, columns, products = [] }: ProductGridProps) {
  const style = { '--columns': columns } as CSSProperties;
  return (
    <section className={styles.grid} style={style}>
      {products.slice(0, limit).map((p) => (
        <article key={p.id} className={styles.card}>
          {isSafeHref(p.imageUrl) && <img className={styles.image} src={p.imageUrl} alt={p.name} />}
          <h3 className={styles.name}>{p.name}</h3>
          <p className={styles.price}>{p.price.toFixed(2)}</p>
        </article>
      ))}
    </section>
  );
}
