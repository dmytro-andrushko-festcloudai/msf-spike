import { t } from '@msf/blocks';
import styles from '../../cart/cart.module.css';

type Order = { number: number; total: number; lines: { productId: string; name: string; price: number; quantity: number }[] };

/** The customer's name and phone stay off the page: its address may be passed on. */
export function OrderConfirmation({ order, prefix, locale }: { order: Order; prefix: string; locale?: string }) {
  return (
    <section className={styles.confirmation}>
      <h1 className={styles.confirmationTitle}>{t('thankYou', locale)}</h1>
      <p>{t('orderReceived', locale)}</p>
      <h2 className={styles.confirmationNumber}>{t('orderNumber', locale).replace('{number}', String(order.number))}</h2>
      <ul className={styles.confirmationLines}>
        {order.lines.map((l) => (
          <li key={l.productId}>
            <span className={styles.name}>{l.name} × {l.quantity}</span>
            <span>{(l.price * l.quantity).toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.total}>{t('total', locale)} {order.total.toFixed(2)}</p>
      <a className={`${styles.button} ${styles.primary}`} href={`${prefix}/`}>
        {t('backHome', locale)}
      </a>
    </section>
  );
}
