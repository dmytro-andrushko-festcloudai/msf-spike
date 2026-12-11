import { toShopProduct, type Store } from '@msf/data';
import { getData } from './data';
import { NO_SHOP, type SiteShop } from './render-page';

export async function siteShopOf(store: Pick<Store, 'id' | 'tenantId' | 'shopEnabled'>): Promise<SiteShop> {
  if (!store.shopEnabled) return NO_SHOP;
  const products = await getData().shop.products(store.tenantId, store.id);
  return {
    shop: true,
    products: products
      .filter((p) => p.visible)
      .map(toShopProduct)
      .map(({ id, name, price, imageUrl, stock }) => ({ id, name, price, imageUrl, ...(stock === undefined ? {} : { stock }) })),
  };
}
