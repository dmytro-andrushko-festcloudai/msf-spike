import type { CSSProperties } from 'react';
import type { Product } from '@poc/data';
import { isSafeHref } from '../link';
import styles from './product-grid.module.css';

export interface ProductGridProps {
  collectionId: string;
  limit: number;
  columns: 2 | 3 | 4;
  products?: Product[];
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
