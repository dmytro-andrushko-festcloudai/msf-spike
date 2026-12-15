'use client';

import { useState, type FormEvent } from 'react';
import { cartTotal, readCart, t, writeCart } from '@msf/blocks';
import { useCartLines } from '../cart/use-cart-lines';
import styles from '../cart/cart.module.css';

/** What an order token looks like; anything else is not followed to a page. */
const ORDER_TOKEN = /^[A-Za-z0-9_-]{8,128}$/;
export const isOrderToken = (value: unknown): value is string => typeof value === 'string' && ORDER_TOKEN.test(value);

/** The page of an order, in the language of the address; the token is the visitor's own, so it is encoded. */
export const orderUrl = (prefix: string, token: string) => `${prefix}/order/${encodeURIComponent(token)}`;

export function CheckoutView({ prefix = '', locale }: { prefix?: string; locale?: string }) {
  const lines = useCartLines();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [placed, setPlaced] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/shop/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: form.get('name'),
          phone: form.get('phone'),
          lines: readCart().map((l) => ({ productId: l.productId, quantity: l.quantity })),
        }),
      });
      const body = (await res.json()) as { token?: string; error?: string };
      if (res.status === 201 && isOrderToken(body.token)) {
        // The emptied cart must not flash its message while the order page loads.
        setPlaced(true);
        writeCart([]);
        window.location.assign(orderUrl(prefix, body.token));
        return;
      }
      setError(body.error ?? t('orderFailed', locale));
    } catch {
      setError(t('orderFailedConnection', locale));
    }
    setSending(false);
  }

  if (placed) return <p role="status" className={styles.notice}>{t('orderPlaced', locale)}</p>;
  if (lines.length === 0) return <p className={styles.empty}>{t('cartEmpty', locale)}</p>;

  return (
    <section className={styles.cart}>
      <ul className={styles.lines}>
        {lines.map((l) => (
          <li key={l.productId} className={styles.line}>
            <span className={styles.name}>{l.name}</span>
            <span>× {l.quantity}</span>
            <span>{(l.price * l.quantity).toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.total}>{t('total', locale)} {cartTotal(lines).toFixed(2)}</p>
      <form onSubmit={submit} className={styles.form}>
        <label>
          {t('formName', locale)}
          <input name="name" required maxLength={100} autoComplete="name" />
        </label>
        <label>
          {t('phone', locale)}
          <input name="phone" required autoComplete="tel" />
        </label>
        <button type="submit" disabled={sending}>
          {t('placeOrder', locale)}
        </button>
      </form>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </section>
  );
}
