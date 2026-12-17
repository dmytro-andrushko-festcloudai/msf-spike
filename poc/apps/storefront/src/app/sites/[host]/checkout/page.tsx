import { cachedPublished } from '../../../../lib/cache';
import { requestLocale } from '../../../../lib/request-locale';
import { loadShop, renderSystemPage, systemMetadata } from '../../../../lib/system-page';
import { CheckoutView } from './checkout-view';

type Params = Promise<{ host: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  return systemMetadata((await params).host, 'checkout');
}

export default async function CheckoutPage({ params }: { params: Params }) {
  const store = await loadShop((await params).host);
  const locale = await requestLocale(store);
  const [terms, privacy] = await Promise.all(['terms', 'privacy'].map(async (slug) => (await cachedPublished(store.id, slug, locale)) !== null));
  return renderSystemPage(store, 'checkout', { content: ({ prefix, locale }) => <CheckoutView prefix={prefix} locale={locale} terms={terms} privacy={privacy} /> });
}
