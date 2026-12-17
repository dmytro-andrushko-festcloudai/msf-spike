'use client';

import { Button } from '@base-ui/react/button';
import { t } from '../i18n/t';
import { addLine, readCart, writeCart } from './cart';
import styles from './add-to-cart.module.css';

export interface AddToCartProps {
  product: { id: string; name: string; price: number; imageUrl?: string; compareAtPrice?: number };
  enabled: boolean;
  /** The reason the button is off, shown in its label. */
  outOfStock?: boolean;
  locale?: string;
}

// Props are plain data: this component is imported from server-rendered blocks.
export function AddToCart({ product, enabled, outOfStock, locale }: AddToCartProps) {
  return (
    <Button
      type="button"
      focusableWhenDisabled
      className={styles.button}
      disabled={!enabled}
      onClick={() => writeCart(addLine(readCart(), {
          productId: product.id,
          name: product.name,
          price: product.price,
          ...(product.imageUrl ? { imageUrl: product.imageUrl } : {}),
          ...(product.compareAtPrice ? { compareAtPrice: product.compareAtPrice } : {}),
        }))}
    >
      {t(!enabled && outOfStock ? 'outOfStock' : 'addToCart', locale)}
    </Button>
  );
}
