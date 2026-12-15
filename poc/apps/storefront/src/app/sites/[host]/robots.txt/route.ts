import { defaultLocaleOf } from '@msf/data';
import { SITE_LOCALE_HEADER } from '../../../../lib/locale-path';
import { getData } from '../../../../lib/data';
import { originOf, resolveSite } from '../../../../lib/site';

export async function GET(req: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const site = await resolveSite(host);
  if (!site) return new Response('Not found', { status: 404 });
  const store = await getData().stores.get(site.tenantId, site.storeId);
  // A language prefix is not another site root: the one robots.txt answers at the root only.
  const asked = req.headers.get(SITE_LOCALE_HEADER);
  if (asked !== null && asked !== defaultLocaleOf(store)) return new Response('Not found', { status: 404 });
  // Anchored, so a page that only starts with these words, such as `/cart-tips`, stays open.
  const prefixes = ['', ...store.locales.slice(1).map((code) => `/${code}`)];
  const hidden = prefixes.flatMap((prefix) => ['cart', 'checkout', 'order'].flatMap((name) => [`Disallow: ${prefix}/${name}$`, `Disallow: ${prefix}/${name}/`]));
  return new Response(`User-agent: *\nAllow: /\n${hidden.join('\n')}\nSitemap: ${originOf(req, decodeURIComponent(host))}/sitemap.xml\n`, {
    headers: { 'content-type': 'text/plain' },
  });
}
