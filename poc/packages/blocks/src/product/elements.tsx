import type { ProductContext } from './context';
import styles from './product.module.css';

export function ProductMeta({ product, label }: { product?: ProductContext; label: string }) {
  if (!product?.sku) return null;
  return (
    <p className={styles.meta}>
      {label}: {product.sku}
    </p>
  );
}
