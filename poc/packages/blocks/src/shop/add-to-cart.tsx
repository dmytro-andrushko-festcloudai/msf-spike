'use client';

import { addLine, readCart, writeCart } from './cart';
import styles from './add-to-cart.module.css';

export interface AddToCartProps {
  product: { id: string; name: string; price: number };
  enabled: boolean;
}

// Props are plain data: this component is imported from server-rendered blocks.
export function AddToCart({ product, enabled }: AddToCartProps) {
  return (
    <button
      type="button"
      className={styles.button}
      disabled={!enabled}
      onClick={() => writeCart(addLine(readCart(), { productId: product.id, name: product.name, price: product.price }))}
    >
      Add to cart
    </button>
  );
}
