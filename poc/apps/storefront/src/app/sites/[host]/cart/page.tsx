import { notFound } from 'next/navigation';
import { cachedPublished } from '../../../../lib/cache';
import { getData } from '../../../../lib/data';
import { SiteFrame } from '../../../../lib/site-frame';
import { DEFAULT_LOCALE, resolveSite } from '../../../../lib/site';
import { CartView } from './cart-view';

type Params = Promise<{ host: string }>;

export default async function CartPage({ params }: { params: Params }) {
  const { host } = await params;
  const site = await resolveSite(host);
  if (!site) notFound();
  const store = await getData().stores.get(site.tenantId, site.storeId);
  if (store.collectionId === '') notFound();
  const home = await cachedPublished(store.id, 'home', DEFAULT_LOCALE);
  return (
    <SiteFrame home={home}>
      <CartView />
    </SiteFrame>
  );
}
