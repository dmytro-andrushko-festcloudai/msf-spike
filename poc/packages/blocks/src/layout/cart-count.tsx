'use client';

import { useEffect, useState } from 'react';
import { t } from '../i18n/t';
import { CART_EVENT, readCart } from '../shop/cart';
import styles from './site-header.module.css';

const MAX_SHOWN = 99;

/** The number of items in the cart. It is drawn only once the page is live, so the HTML does not depend on the cart and one copy serves every visitor. */
export function CartCount({ locale }: { locale?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const sync = () => setCount(readCart().reduce((n, l) => n + l.quantity, 0));
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  if (count < 1) return null;
  return (
    <>
      <span className={styles.badge} data-cart-count="" aria-hidden="true">
        {count > MAX_SHOWN ? `${MAX_SHOWN}+` : count}
      </span>
      <span className={styles.sr}>{t('cartCount', locale).replace('{count}', count > MAX_SHOWN ? `${MAX_SHOWN}+` : String(count))}</span>
    </>
  );
}
