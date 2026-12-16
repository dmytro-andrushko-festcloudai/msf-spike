import { notFound } from 'next/navigation';
import { getData } from '../../../../../lib/data';
import { refreshPlatformProducts } from '../../../../../lib/platform-products';
import { productContextOf } from '../../../../../lib/shop-products';
import { loadShop, renderSystemPage, systemMetadata } from '../../../../../lib/system-page';

type Params = Promise<{ host: string; productId: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { host, productId } = await params;
  return systemMetadata(host, 'product', `/products/${encodeURIComponent(productId)}`);
}

export default async function ProductPage({ params }: { params: Params }) {
  const { host, productId } = await params;
  const store = await loadShop(host);
  // A hidden product and one outside the catalog look the same from outside: both are not found.
  await refreshPlatformProducts(store);
  const product = (await getData().shop.products(store.tenantId, store.id)).find((p) => p.id === productId && p.visible);
  if (!product) notFound();
  return renderSystemPage(store, 'product', { product: productContextOf(product) });
}
