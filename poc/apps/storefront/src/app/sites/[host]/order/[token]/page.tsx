import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getData } from '../../../../../lib/data';
import { loadShop, renderSystemPage, systemMetadata } from '../../../../../lib/system-page';
import { OrderConfirmation } from './order-confirmation';

type Params = Promise<{ host: string; token: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return { ...(await systemMetadata((await params).host, 'order')), robots: { index: false, follow: false } };
}

export default async function OrderPage({ params }: { params: Params }) {
  const { host, token } = await params;
  const store = await loadShop(host);
  const order = await getData().shop.order(store.tenantId, store.id, token);
  if (!order) notFound();
  return renderSystemPage(store, 'order', { content: ({ prefix, locale }) => <OrderConfirmation order={order} prefix={prefix} locale={locale} /> });
}
