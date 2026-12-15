import { isSiteLocale } from '@msf/block-schema';
import { SITEMAP_LOCALE_HEADER } from '../../../../lib/locale-path';
import { getData } from '../../../../lib/data';
import { sitemapIndexXml, sitemapUrlsetXml } from '../../../../lib/seo';
import { originOf, resolveSite } from '../../../../lib/site';
import { sitemapPaths } from '../../../../lib/sitemap';

export const dynamic = 'force-dynamic';

const xml = (body: string) => new Response(body, { headers: { 'content-type': 'application/xml' } });

export async function GET(req: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const site = await resolveSite(host);
  if (!site) return new Response('Not found', { status: 404 });
  const store = await getData().stores.get(site.tenantId, site.storeId);
  const origin = originOf(req, decodeURIComponent(host));
  const urls = async (locale: string) => (await sitemapPaths(store, locale)).map((path) => `${origin}${path}`);

  const asked = req.headers.get(SITEMAP_LOCALE_HEADER);
  if (asked !== null) {
    const locations = isSiteLocale(asked) && store.locales.includes(asked) ? await urls(asked) : [];
    return locations.length > 0 ? xml(sitemapUrlsetXml(locations)) : new Response('Not found', { status: 404 });
  }

  const published: string[] = [];
  for (const locale of store.locales) if ((await sitemapPaths(store, locale)).length > 0) published.push(locale);
  if (published.length > 1) return xml(sitemapIndexXml(origin, published));
  return xml(sitemapUrlsetXml(await urls(published[0] ?? store.locales[0]!)));
}
