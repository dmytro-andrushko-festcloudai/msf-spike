import { defaultLocaleOf, isSystemSlug, NOT_FOUND_SLUG } from '@msf/data';
import { getData } from '../../../../lib/data';
import { siteShopOf } from '../../../../lib/shop-products';
import { originOf, resolveSite } from '../../../../lib/site';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const site = await resolveSite(host);
  if (!site) return new Response('Not found', { status: 404 });
  const store = await getData().stores.get(site.tenantId, site.storeId);
  const pages = await getData().pages.list(site.tenantId, site.storeId);
  const home = await getData().pages.publishedHome(store.id);
  const locale = defaultLocaleOf(store);
  const published: string[] = [];
  for (const p of pages) {
    if (p.locale !== locale || p.status === 'removed' || isSystemSlug(p.slug) || p.slug === NOT_FOUND_SLUG) continue;
    if (await getData().pages.getPublished(store.id, p.slug, p.locale)) published.push(p.slug);
  }
  const shop = await siteShopOf(store);
  const paths = [
    ...published.map((slug) => (slug === home ? '/' : `/${slug}`)),
    ...(shop.shop ? ['/products'] : []),
    ...shop.products.map((p) => `/products/${encodeURIComponent(p.id)}`),
  ];
  const origin = originOf(req, decodeURIComponent(host));
  const urls = paths.map((path) => `<url><loc>${origin}${path}</loc></url>`).join('');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    { headers: { 'content-type': 'application/xml' } },
  );
}
