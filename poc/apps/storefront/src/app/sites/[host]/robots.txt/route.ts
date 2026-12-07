import { originOf, resolveSite } from '../../../../lib/site';

export async function GET(req: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  if (!(await resolveSite(host))) return new Response('Not found', { status: 404 });
  return new Response(`User-agent: *\nAllow: /\nSitemap: ${originOf(req, decodeURIComponent(host))}/sitemap.xml\n`, {
    headers: { 'content-type': 'text/plain' },
  });
}
