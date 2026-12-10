'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CART_EVENT, cartTotal, readCart, setQuantity, writeCart, type CartLine } from '@msf/blocks';
import styles from './cart.module.css';

type Notice = { kind: 'ok' | 'error'; text: string };

export function CartView() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const sync = () => setLines(readCart());
    sync();
    window.addEventListener(CART_EVENT, sync);
    return () => window.removeEventListener(CART_EVENT, sync);
  }, []);

  const change = (productId: string, quantity: number) => writeCart(setQuantity(readCart(), productId, quantity));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSending(true);
    setNotice(null);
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
      const body = (await res.json()) as { number?: number; total?: number; error?: string };
      if (res.status === 201) {
        writeCart([]);
        setNotice({ kind: 'ok', text: `Order #${body.number} placed. Total ${body.total?.toFixed(2)}` });
      } else {
        setNotice({ kind: 'error', text: body.error ?? 'The order was not placed.' });
      }
    } catch {
      setNotice({ kind: 'error', text: 'The order was not placed. Check the connection and try again.' });
    } finally {
      setSending(false);
    }
  }

  if (notice?.kind === 'ok') return <p role="status" className={styles.notice}>{notice.text}</p>;
  if (lines.length === 0) return <p className={styles.empty}>Your cart is empty</p>;

  return (
    <section className={styles.cart}>
      <ul className={styles.lines}>
        {lines.map((l) => (
          <li key={l.productId} className={styles.line}>
            <span className={styles.name}>{l.name}</span>
            <label>
              Quantity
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
              Remove
            </button>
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
      {notice && <p role="alert" className={styles.error}>{notice.text}</p>}
    </section>
  );
}
