import { loadShop, renderSystemPage, systemMetadata } from '../../../../lib/system-page';
import { CartView } from './cart-view';

type Params = Promise<{ host: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  return systemMetadata((await params).host, 'cart');
}

export default async function CartPage({ params }: { params: Params }) {
  return renderSystemPage(await loadShop((await params).host), 'cart', { content: ({ prefix, locale }) => <CartView prefix={prefix} locale={locale} /> });
}
