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
  return new Response(`User-agent: *\nAllow: /\nSitemap: ${originOf(req, decodeURIComponent(host))}/sitemap.xml\n`, {
    headers: { 'content-type': 'text/plain' },
  });
}
