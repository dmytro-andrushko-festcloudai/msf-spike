'use client';

import { useId, useState, type FormEvent } from 'react';
import { cartTotal, isSafeHref, readCart, t, writeCart } from '@msf/blocks';
import { useCartLines } from '../cart/use-cart-lines';
import styles from '../cart/cart.module.css';

/** What an order token looks like; anything else is not followed to a page. */
const ORDER_TOKEN = /^[A-Za-z0-9_-]{8,128}$/;
export const isOrderToken = (value: unknown): value is string => typeof value === 'string' && ORDER_TOKEN.test(value);

/** The page of an order, in the language of the address; the token is the visitor's own, so it is encoded. */
export const orderUrl = (prefix: string, token: string) => `${prefix}/order/${encodeURIComponent(token)}`;

/** `terms` and `privacy` say whether the site has those pages; a link to a page it lacks would lead to a 404. */
export function CheckoutView({ prefix = '', locale, terms = false, privacy = false }: { prefix?: string; locale?: string; terms?: boolean; privacy?: boolean }) {
  const formId = useId();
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

  const count = lines.reduce((sum, l) => sum + l.quantity, 0);
  const total = cartTotal(lines).toFixed(2);

  return (
    <section className={styles.page}>
      <nav aria-label={t('myOrder', locale)} className={styles.crumbs}>
        <a href={`${prefix}/cart`}>{t('cartCrumb', locale)}</a>
        <span aria-hidden="true"> &gt; </span>
        <span aria-current="page">{t('checkout', locale)}</span>
      </nav>
      <div className={styles.layout}>
        <div className={styles.checkoutMain}>
          <h1 className={styles.title}>{t('myOrder', locale)}</h1>
          <ul className={`${styles.items} ${styles.orderCard}`}>
            {lines.map((l) => (
              <li key={l.productId} className={styles.orderLine}>
                <div className={styles.picture}>
                  {isSafeHref(l.imageUrl) ? <img src={l.imageUrl} alt="" /> : <span>{t('noPhoto', locale)}</span>}
                </div>
                <span className={styles.name}>{l.name} × {l.quantity}</span>
                <span className={styles.lineSum}>{(l.price * l.quantity).toFixed(2)}</span>
              </li>
            ))}
          </ul>
          <form id={formId} onSubmit={submit} className={styles.checkoutForm}>
            <fieldset className={styles.section}>
              <legend className={styles.sectionTitle}>1. {t('yourDetails', locale)}</legend>
              <label className={styles.field}>
                {t('formName', locale)}
                <input name="name" required maxLength={100} autoComplete="name" />
              </label>
              <label className={styles.field}>
                {t('phone', locale)}
                <input name="phone" type="tel" required autoComplete="tel" />
              </label>
            </fieldset>
          </form>
          {error && <p role="alert" className={styles.error}>{error}</p>}
        </div>
        <div className={styles.checkoutSide}>
          <aside className={styles.summary} data-testid="checkout-summary">
            <h2 className={styles.summaryTitle}>{t('orderTotal', locale)}</h2>
            <dl className={styles.rows}>
              <div className={styles.row}>
                <dt>{t('itemsLabel', locale)}:</dt>
                <dd>{t('pieces', locale).replace('{count}', String(count))}</dd>
              </div>
              <div className={`${styles.row} ${styles.payRow}`}>
                <dt>{t('total', locale)}:</dt>
                <dd>{total}</dd>
              </div>
            </dl>
            <button type="submit" form={formId} disabled={sending} className={`${styles.button} ${styles.primary} ${styles.checkoutButton}`}>
              {t('placeOrder', locale)}
            </button>
          </aside>
          {(terms || privacy) && (
            <div className={styles.accept}>
              <p>{t('acceptTerms', locale)}</p>
              <ul>
                {terms && <li><a href={`${prefix}/terms`}>{t('termsLink', locale)}</a></li>}
                {privacy && <li><a href={`${prefix}/privacy`}>{t('privacyLink', locale)}</a></li>}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
