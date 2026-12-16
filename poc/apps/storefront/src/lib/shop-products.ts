import { toProductContext, type ProductContext } from '@msf/blocks';
import { toShopProduct, type AdminProduct, type Store } from '@msf/data';
import { getData } from './data';
import { refreshPlatformProducts } from './platform-products';
import { NO_SHOP, type SiteShop } from './render-page';

export async function siteShopOf(store: Pick<Store, 'id' | 'tenantId' | 'shopEnabled' | 'platformSource'>): Promise<SiteShop> {
  if (!store.shopEnabled) return NO_SHOP;
  await refreshPlatformProducts(store);
  const products = await getData().shop.products(store.tenantId, store.id);
  return {
    shop: true,
    products: products
      .filter((p) => p.visible)
      .map(toShopProduct)
      .map(({ id, name, price, imageUrl, stock }) => ({ id, name, price, imageUrl, ...(stock === undefined ? {} : { stock }) })),
  };
}

/** What the blocks of a product page show: the product as the site sells it. */
export const productContextOf = (product: AdminProduct): ProductContext => toProductContext(toShopProduct(product));
