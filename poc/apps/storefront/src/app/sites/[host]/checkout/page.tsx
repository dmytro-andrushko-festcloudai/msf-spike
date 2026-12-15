import { loadShop, renderSystemPage, systemMetadata } from '../../../../lib/system-page';
import { CheckoutView } from './checkout-view';

type Params = Promise<{ host: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  return systemMetadata((await params).host, 'checkout');
}

export default async function CheckoutPage({ params }: { params: Params }) {
  return renderSystemPage(await loadShop((await params).host), 'checkout', { content: ({ prefix, locale }) => <CheckoutView prefix={prefix} locale={locale} /> });
}
