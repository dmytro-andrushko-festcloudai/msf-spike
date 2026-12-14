'use client';

import { useState } from 'react';
import { adaptiveClasses } from '../primitives/shared';
import buttonStyles from '../primitives/button.module.css';
import { t } from '../i18n/t';
import { addLine, readCart, writeCart } from '../shop/cart';
import type { ProductContext } from './context';
import styles from './product.module.css';

export interface BuyButtonProps {
  product?: ProductContext;
  label: string;
  variant: 'primary' | 'secondary' | 'outline';
  showQuantity: boolean;
  locale?: string;
  editor?: boolean;
}

export function BuyButton({ product, label, variant, showQuantity, locale, editor }: BuyButtonProps) {
  const [quantity, setQuantity] = useState(1);
  if (!product) return null;
  const soldOut = product.stock === 0;
  const colors = adaptiveClasses(buttonStyles, { desktop: { variant }, tablet: { variant }, mobile: { variant } }, 'variant', 'primary', [
    'primary',
    'secondary',
    'outline',
  ]);
  const buy = () => {
    const { id: productId, name, price } = product;
    writeCart(addLine(readCart(), { productId, name, price }, quantity));
  };
  return (
    <div className={`${styles.buy} ${editor ? styles.inert : ''}`}>
      {showQuantity && !soldOut && (
        <input
          type="number"
          className={styles.quantity}
          aria-label={t('quantity', locale)}
          min={1}
          max={99}
          value={quantity}
          readOnly={editor}
          onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
        />
      )}
      <button type="button" className={`${buttonStyles.button} ${buttonStyles.md} ${colors.join(' ')}`} disabled={soldOut} onClick={editor ? undefined : buy}>
        {soldOut ? t('outOfStock', locale) : label}
      </button>
    </div>
  );
}
