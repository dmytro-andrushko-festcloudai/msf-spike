import { loadShop, renderSystemPage, systemMetadata } from '../../../../lib/system-page';

type Params = Promise<{ host: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  return systemMetadata((await params).host, 'products', '/products');
}

export default async function ProductsPage({ params }: { params: Params }) {
  return renderSystemPage(await loadShop((await params).host), 'products');
}
