'use client';

import { useState, type FormEvent } from 'react';
import { cartTotal, readCart, writeCart } from '@msf/blocks';
import { useCartLines } from '../cart/use-cart-lines';
import styles from '../cart/cart.module.css';

/** The page of an order, in the language of the address; the token is the visitor's own, so it is encoded. */
export const orderUrl = (prefix: string, token: string) => `${prefix}/order/${encodeURIComponent(token)}`;

export function CheckoutView({ prefix = '' }: { prefix?: string }) {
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
      if (res.status === 201) {
        // The emptied cart must not flash its message while the order page loads.
        setPlaced(true);
        writeCart([]);
        window.location.assign(orderUrl(prefix, String(body.token)));
        return;
      }
      setError(body.error ?? 'The order was not placed.');
    } catch {
      setError('The order was not placed. Check the connection and try again.');
    }
    setSending(false);
  }

  if (placed) return <p role="status" className={styles.notice}>Order placed. Opening it…</p>;
  if (lines.length === 0) return <p className={styles.empty}>Your cart is empty</p>;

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
      <p className={styles.total}>Total {cartTotal(lines).toFixed(2)}</p>
      <form onSubmit={submit} className={styles.form}>
        <label>
          Name
          <input name="name" required maxLength={100} autoComplete="name" />
        </label>
        <label>
          Phone
          <input name="phone" required autoComplete="tel" />
        </label>
        <button type="submit" disabled={sending}>
          Place order
        </button>
      </form>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </section>
  );
}
