import { isSystemSlug, NOT_FOUND_SLUG, defaultLocaleOf, type Store } from '@msf/data';
import { getData } from './data';
import { localePath } from './locale-path';
import { siteShopOf } from './shop-products';

/** The slugs of the public pages a language has published; the cart, the checkout, an order and the 404 page are never among them. */
async function publishedSlugs(store: Store, locale: string): Promise<string[]> {
  const data = getData();
  const slugs: string[] = [];
  for (const p of await data.pages.list(store.tenantId, store.id)) {
    if (p.locale !== locale || p.status === 'removed' || isSystemSlug(p.slug) || p.slug === NOT_FOUND_SLUG) continue;
    if (await data.pages.getPublished(store.id, p.slug, locale)) slugs.push(p.slug);
  }
  return slugs;
}

/**
 * Whether the shop page `slug` (`products` or `product`) answers in a language. The default language always does,
 * with a stand-in page when its own is not published. Another language does once it has a public page, and then
 * either has its own published page or shows the stand-in under its published home. The sitemap and `hreflang`
 * both ask this, so they name the same addresses.
 */
export async function shopPageServed(store: Store, slug: string, locale: string): Promise<boolean> {
  if (!store.shopEnabled) return false;
  if (locale === defaultLocaleOf(store)) return true;
  const data = getData();
  if ((await publishedSlugs(store, locale)).length === 0) return false;
  return (await data.pages.getPublished(store.id, slug, locale)) !== null || (await data.pages.getPublished(store.id, '', locale)) !== null;
}

/** The public paths of a language, written with its prefix; empty when it has nothing published. */
export async function sitemapPaths(store: Store, locale: string): Promise<string[]> {
  const home = await getData().pages.publishedHome(store.id);
  const paths = (await publishedSlugs(store, locale)).map((slug) => (slug === home ? '/' : `/${slug}`));
  const shop = await siteShopOf(store);
  if (shop.shop) {
    if (await shopPageServed(store, 'products', locale)) paths.push('/products');
    if (await shopPageServed(store, 'product', locale)) paths.push(...shop.products.map((p) => `/products/${encodeURIComponent(p.id)}`));
  }
  return paths.map((path) => localePath(path, locale, store));
}
