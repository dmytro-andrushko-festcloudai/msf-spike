'use client';

import { cartTotal, readCart, setQuantity, t, writeCart } from '@msf/blocks';
import { useCartLines } from './use-cart-lines';
import styles from './cart.module.css';

export function CartView({ prefix = '', locale }: { prefix?: string; locale?: string }) {
  const lines = useCartLines();
  const change = (productId: string, quantity: number) => writeCart(setQuantity(readCart(), productId, quantity));

  if (lines.length === 0) return <p className={styles.empty}>{t('cartEmpty', locale)}</p>;

  return (
    <section className={styles.cart}>
      <ul className={styles.lines}>
        {lines.map((l) => (
          <li key={l.productId} className={styles.line}>
            <span className={styles.name}>{l.name}</span>
            <label>
              {t('quantity', locale)}
              <input
                type="number"
                min={1}
                max={99}
                value={l.quantity}
                onChange={(e) => {
                  if (Number(e.target.value) >= 1) change(l.productId, Number(e.target.value));
                }}
              />
            </label>
            <span>{(l.price * l.quantity).toFixed(2)}</span>
            <button type="button" onClick={() => change(l.productId, 0)}>
              {t('remove', locale)}
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.total}>{t('total', locale)} {cartTotal(lines).toFixed(2)}</p>
      <a className={styles.checkout} href={`${prefix}/checkout`}>
        {t('checkout', locale)}
      </a>
    </section>
  );
}
