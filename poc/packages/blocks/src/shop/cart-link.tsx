'use client';

import { useEffect, useState } from 'react';
import { t } from '../i18n/t';
import { CART_EVENT, readCart } from './cart';
import styles from './cart-link.module.css';

export function CartLink({ locale, pathPrefix = '' }: { locale?: string; pathPrefix?: string }) {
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
  return (
    <a className={styles.link} href={`${pathPrefix}/cart`}>
      {t('cart', locale)} ({count})
    </a>
  );
}
