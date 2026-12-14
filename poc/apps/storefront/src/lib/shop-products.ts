import { toProductContext, type ProductContext } from '@msf/blocks';
import { toShopProduct, type AdminProduct, type Store } from '@msf/data';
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

/** What the blocks of a product page show: the product as the site sells it, with the name of the catalog it comes from. */
export async function productContextOf(product: AdminProduct): Promise<ProductContext> {
  const catalog = product.catalogId ? (await getData().catalog.list()).find((c) => c.id === product.catalogId) : undefined;
  return toProductContext({ ...toShopProduct(product), ...(catalog ? { collectionName: catalog.name } : {}) });
}
