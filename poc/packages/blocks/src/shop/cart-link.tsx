'use client';

import { useEffect, useState } from 'react';
import { CART_EVENT, readCart } from './cart';
import styles from './cart-link.module.css';

export function CartLink() {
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
    <a className={styles.link} href="/cart">
      Cart ({count})
    </a>
  );
}
