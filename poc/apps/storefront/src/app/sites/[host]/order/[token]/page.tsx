import type { Metadata } from 'next';
import { t } from '@msf/blocks';
import { notFound } from 'next/navigation';
import { getData } from '../../../../../lib/data';
import { loadShop, renderSystemPage, systemMetadata } from '../../../../../lib/system-page';
import styles from '../../cart/cart.module.css';

type Params = Promise<{ host: string; token: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return { ...(await systemMetadata((await params).host, 'order')), robots: { index: false, follow: false } };
}

export default async function OrderPage({ params }: { params: Params }) {
  const { host, token } = await params;
  const store = await loadShop(host);
  const order = await getData().shop.order(store.tenantId, store.id, token);
  if (!order) notFound();
  // The customer's name and phone stay off the page: its address may be passed on.
  return renderSystemPage(
    store,
    'order',
    { content: ({ locale }) => <section className={styles.cart}>
      <h1>{t('orderNumber', locale).replace('{number}', String(order.number))}</h1>
      <ul className={styles.lines}>
        {order.lines.map((l) => (
          <li key={l.productId} className={styles.line}>
            <span className={styles.name}>{l.name}</span>
            <span>× {l.quantity}</span>
            <span>{(l.price * l.quantity).toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.total}>{t('total', locale)} {order.total.toFixed(2)}</p>
    </section> },
  );
}
