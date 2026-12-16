'use client';

import { useEffect, useState } from 'react';
import { Toggle } from '@base-ui/react/toggle';
import { t } from '../i18n/t';
import { readWishlist, toggleWishlistId, writeWishlist } from './wishlist';
import styles from './wishlist-button.module.css';

export interface WishlistButtonProps {
  productId: string;
  locale?: string;
}

/** A heart that keeps the product on the visitor's wish list, in the visitor's browser only. */
export function WishlistButton({ productId, locale }: WishlistButtonProps) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(readWishlist().includes(productId)), [productId]);

  const toggle = () => {
    const next = toggleWishlistId(readWishlist(), productId);
    writeWishlist(next);
    setOn(next.includes(productId));
  };

  return (
    <Toggle className={`${styles.heart} ${on ? styles.on : ''}`} pressed={on} onPressedChange={toggle} aria-label={t(on ? 'removeFromWishlist' : 'addToWishlist', locale)}>
      {on ? '♥' : '♡'}
    </Toggle>
  );
}
