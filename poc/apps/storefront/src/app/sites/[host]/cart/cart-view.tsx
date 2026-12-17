'use client';

import type { ReactNode } from 'react';
import { cartTotal, isSafeHref, readCart, setQuantity, t, writeCart, type CartLine } from '@msf/blocks';
import { useCartLines } from './use-cart-lines';
import styles from './cart.module.css';

const MAX_QUANTITY = 99;
const money = (value: number) => value.toFixed(2);
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

const icon = (path: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    {path}
  </svg>
);
const MINUS = icon(<path d="M5 12h14" />);
const PLUS = icon(<path d="M5 12h14M12 5v14" />);
const CROSS = icon(<path d="M6 6l12 12M18 6L6 18" />);

const change = (productId: string, quantity: number) => writeCart(setQuantity(readCart(), productId, quantity));

function Line({ line: l, locale }: { line: CartLine; locale?: string }) {
  const sale = l.compareAtPrice !== undefined && l.compareAtPrice > l.price;
  return (
    <li className={styles.item}>
      <div className={styles.picture}>
        {isSafeHref(l.imageUrl) ? <img src={l.imageUrl} alt="" /> : <span>{t('noPhoto', locale)}</span>}
      </div>
      <div className={styles.about}>
        <span className={styles.name}>{l.name}</span>
      </div>
      <div className={styles.unit}>
        {sale && <s className={styles.oldPrice}>{money(l.compareAtPrice!)}</s>}
        <span>{money(l.price)}</span>
      </div>
      <div className={styles.stepper}>
        <button type="button" className={styles.step} aria-label={t('decreaseQuantity', locale)} disabled={l.quantity <= 1} onClick={() => change(l.productId, l.quantity - 1)}>
          {MINUS}
        </button>
        <input
          className={styles.quantity}
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_QUANTITY}
          aria-label={`${t('quantity', locale)}: ${l.name}`}
          value={l.quantity}
          onChange={(e) => {
            if (Number(e.target.value) >= 1) change(l.productId, Number(e.target.value));
          }}
        />
        <button type="button" className={styles.step} aria-label={t('increaseQuantity', locale)} disabled={l.quantity >= MAX_QUANTITY} onClick={() => change(l.productId, l.quantity + 1)}>
          {PLUS}
        </button>
      </div>
      <span className={styles.lineSum}>{money(l.price * l.quantity)}</span>
      <button type="button" className={styles.removeButton} aria-label={fill(t('removeItem', locale), { name: l.name })} onClick={() => change(l.productId, 0)}>
        {CROSS}
      </button>
    </li>
  );
}

export function CartView({ prefix = '', locale }: { prefix?: string; locale?: string }) {
  const lines = useCartLines();
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);
  const total = money(cartTotal(lines));

  return (
    <section className={styles.page}>
      <div className={styles.head}>
        <h1 className={styles.title}>{t('myCart', locale)}</h1>
        <a className={`${styles.button} ${styles.outline}`} href={`${prefix}/products`}>
          {t('continueShopping', locale)}
        </a>
      </div>
      {lines.length === 0 ? (
        <div className={styles.emptyState}>
          <h2 className={styles.emptyTitle}>{t('cartEmpty', locale)}</h2>
          <p className={styles.emptyHint}>{t('cartEmptyHint', locale)}</p>
        </div>
      ) : (
        <div className={styles.layout}>
          <ul className={styles.items}>
            {lines.map((l) => (
              <Line key={l.productId} line={l} locale={locale} />
            ))}
          </ul>
          <aside className={styles.summary} data-testid="cart-summary">
            <h2 className={styles.summaryTitle}>{t('orderTotal', locale)}</h2>
            <dl className={styles.rows}>
              <div className={styles.row}>
                <dt>{t('itemsLabel', locale)}:</dt>
                <dd>{fill(t('pieces', locale), { count: String(count) })}</dd>
              </div>
              <div className={styles.row}>
                <dt>{t('total', locale)}:</dt>
                <dd>{total}</dd>
              </div>
              <div className={`${styles.row} ${styles.payRow}`}>
                <dt>{t('toPay', locale)}:</dt>
                <dd>{total}</dd>
              </div>
            </dl>
            <a className={`${styles.button} ${styles.primary} ${styles.checkoutButton}`} href={`${prefix}/checkout`}>
              {t('checkout', locale)}
            </a>
          </aside>
        </div>
      )}
    </section>
  );
}
