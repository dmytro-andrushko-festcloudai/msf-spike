import { notFound } from 'next/navigation';
import { AddToCart, isSafeHref } from '@msf/blocks';
import { cachedPublished } from '../../../../../lib/cache';
import { getData } from '../../../../../lib/data';
import { SiteFrame } from '../../../../../lib/site-frame';
import { DEFAULT_LOCALE, resolveSite } from '../../../../../lib/site';
import styles from './product.module.css';

type Params = Promise<{ host: string; productId: string }>;

export default async function ProductPage({ params }: { params: Params }) {
  const { host, productId } = await params;
  const site = await resolveSite(host);
  if (!site) notFound();
  const data = getData();
  const store = await data.stores.get(site.tenantId, site.storeId);
  // A hidden product and one outside the catalog look the same from outside: both are not found.
  const product = (await data.shop.products(site.tenantId, store.id)).find((p) => p.id === productId && p.visible);
  if (!product) notFound();
  const home = await cachedPublished(store.id, 'home', DEFAULT_LOCALE);
  return (
    <SiteFrame home={home}>
      <article className={styles.product}>
        {isSafeHref(product.imageUrl) && <img className={styles.image} src={product.imageUrl} alt={product.name} />}
        <div>
          <h1 className={styles.name}>{product.name}</h1>
          <p className={styles.price}>{product.price.toFixed(2)}</p>
          <p className={styles.description}>{product.description}</p>
          <AddToCart product={product} enabled />
        </div>
      </article>
    </SiteFrame>
  );
}
