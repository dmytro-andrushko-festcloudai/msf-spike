import { isSystemSlug, NOT_FOUND_SLUG, defaultLocaleOf, type Store } from '@msf/data';
import { getData } from './data';
import { localePath } from './locale-path';
import { siteShopOf } from './shop-products';

/**
 * The paths of a language that are public and published: its pages, and the shop pages when the site has a shop.
 * The cart, the checkout, an order and the 404 page are never listed. A language other than the default lists the
 * shop pages only once it has published the page that shows them.
 */
export async function sitemapPaths(store: Store, locale: string): Promise<string[]> {
  const data = getData();
  const pages = await data.pages.list(store.tenantId, store.id);
  const home = await data.pages.publishedHome(store.id);
  const published: string[] = [];
  for (const p of pages) {
    if (p.locale !== locale || p.status === 'removed' || isSystemSlug(p.slug) || p.slug === NOT_FOUND_SLUG) continue;
    if (await data.pages.getPublished(store.id, p.slug, locale)) published.push(p.slug);
  }
  const shop = await siteShopOf(store);
  const own = locale === defaultLocaleOf(store);
  const has = async (slug: string) => own || (await data.pages.getPublished(store.id, slug, locale)) !== null;
  const shopPaths: string[] = [];
  if (shop.shop && (own || published.length > 0)) {
    if (await has('products')) shopPaths.push('/products');
    if (await has('product')) shopPaths.push(...shop.products.map((p) => `/products/${encodeURIComponent(p.id)}`));
  }
  const paths = [...published.map((slug) => (slug === home ? '/' : `/${slug}`)), ...shopPaths];
  return paths.map((path) => localePath(path, locale, store));
}
