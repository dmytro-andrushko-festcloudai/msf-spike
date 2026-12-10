import type { Store } from '@msf/data';
import { getData } from './data';
import { NO_SHOP, type SiteShop } from './render-page';

export async function siteShopOf(store: Pick<Store, 'id' | 'tenantId' | 'collectionId'>): Promise<SiteShop> {
  if (store.collectionId === '') return NO_SHOP;
  const products = await getData().shop.products(store.tenantId, store.id);
  return {
    shop: true,
    products: products
      .filter((p) => p.visible)
      .map(({ id, name, price, imageUrl }) => ({ id, name, price, imageUrl })),
  };
}
