import { notFound } from 'next/navigation';
import { AddToCart, isSafeHref } from '@msf/blocks';
import { getData } from '../../../../../lib/data';
import { loadShop, renderSystemPage, systemMetadata } from '../../../../../lib/system-page';
import styles from './product.module.css';

type Params = Promise<{ host: string; productId: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  return systemMetadata((await params).host, 'product');
}

export default async function ProductPage({ params }: { params: Params }) {
  const { host, productId } = await params;
  const store = await loadShop(host);
  // A hidden product and one outside the catalog look the same from outside: both are not found.
  const product = (await getData().shop.products(store.tenantId, store.id)).find((p) => p.id === productId && p.visible);
  if (!product) notFound();
  return renderSystemPage(
    store,
    'product',
    <article className={styles.product}>
      {isSafeHref(product.imageUrl) && <img className={styles.image} src={product.imageUrl} alt={product.name} />}
      <div>
        <h1 className={styles.name}>{product.name}</h1>
        <p className={styles.price}>{product.price.toFixed(2)}</p>
        <p className={styles.description}>{product.description}</p>
        <AddToCart product={product} enabled />
      </div>
    </article>,
  );
}
