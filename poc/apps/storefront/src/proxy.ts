import { NextResponse, type NextRequest } from 'next/server';
import { cacheHeadersOf, storeOfHost } from './lib/cache-policy';
import { SITEMAP_LOCALE_HEADER, SITE_LOCALE_HEADER, parseLocalePath, sitemapLocaleOf } from './lib/locale-path';
import { EMBED_FRAME_SOURCES } from '@msf/block-schema';
import { allowedOrigins } from './lib/frame';
import { normalizeHost } from './lib/host';
import { liveMaintenance, maintenancePageOf, neverPublished, notPublishedPageOf } from './lib/maintenance';
import { blocksTokenValid, previewTokenMatches } from './lib/preview';

const RESERVED = '_(?:blocks|preview)(?:\\/|$)';
const PASS_THROUGH = new RegExp(`^\\/(?:_next\\/|api\\/|${RESERVED}|media\\/|stock\\/|template-previews\\/|block-previews\\/|block-icons\\/|block-assets\\/|bench\\/|favicon\\.ico$)`);
const MEDIA = /^\/media\//;
const STOCK = /^\/(?:stock|template-previews)\//;
const FRAMEABLE = new RegExp(`^\\/${RESERVED}`);
const PREVIEW = /^\/_preview(?:\/|$)/;
const BLOCKS = /^\/_blocks(?:\/|$)/;
const API = /^\/api(?:\/|$)/;
const PREVIEW_PAGE = /^\/_preview\/([^/]+)\/([^/]+)$/;
// The cart, the checkout and an order are per visitor, so no shared cache may hold them.
const PERSONAL = /^\/(?:cart|checkout|order)(?:\/|$)/;

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

async function pageAllowed(
  req: NextRequest,
  pattern: RegExp,
  matches: (storeId: string, slug: string, pt: string | null) => Promise<boolean>,
): Promise<boolean> {
  const m = pattern.exec(req.nextUrl.pathname);
  const storeId = m && decode(m[1]!);
  const slug = m && decode(m[2]!);
  if (!storeId || !slug) return false;
  return matches(storeId, slug, req.nextUrl.searchParams.get('pt'));
}

// A header only the proxy may set must not reach a route as the browser sent it.
function pass(req: NextRequest): NextResponse {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.delete(SITE_LOCALE_HEADER);
  requestHeaders.delete(SITEMAP_LOCALE_HEADER);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

async function route(req: NextRequest): Promise<NextResponse> {
  const path = req.nextUrl.pathname;
  if (PREVIEW.test(path)) {
    return (await pageAllowed(req, PREVIEW_PAGE, previewTokenMatches))
      ? pass(req)
      : new NextResponse('Forbidden', { status: 403 });
  }
  if (BLOCKS.test(path)) {
    return (await blocksTokenValid(req.nextUrl.searchParams.get('pt')))
      ? pass(req)
      : new NextResponse('Forbidden', { status: 403 });
  }
  if (PASS_THROUGH.test(path)) return pass(req);
  const host = normalizeHost(req.headers.get('host'));
  if (!host) return new NextResponse('Not found', { status: 404 });
  const store = await storeOfHost(host);
  // Read straight from the data, like `storeOfHost`: a cached answer could keep the site closed after it is opened.
  const closed = store && (await liveMaintenance(store));
  if (store && closed) {
    const page = maintenancePageOf(store, closed.text);
    return new NextResponse(page.body, { status: page.status, headers: page.headers });
  }
  if (store && (await neverPublished(store))) {
    const page = notPublishedPageOf(store);
    return new NextResponse(page.body, { status: page.status, headers: page.headers });
  }
  const listed = store ? sitemapLocaleOf(path, store) : null;
  const parsed = store ? (listed ? ({ kind: 'serve', locale: listed, path: '/sitemap.xml' } as const) : parseLocalePath(path, store)) : null;
  if (parsed?.kind === 'redirect') {
    // The location is a path of this host: parseLocalePath leaves no leading `//` or `\`, and the query stays as sent.
    // The host is the one the site was found by, not the origin Next derived from the URL, which may be an internal one.
    const target = req.nextUrl.clone();
    target.hostname = host;
    target.port = /:(\d+)$/.exec(req.headers.get('host') ?? '')?.[1] ?? '';
    target.pathname = parsed.location;
    const proto = req.headers.get('x-forwarded-proto');
    if (proto === 'https' || proto === 'http') target.protocol = proto;
    const res = NextResponse.redirect(target, 308);
    // A permanent redirect is kept by browsers for good, and the default language can change.
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }
  const sitePath = parsed?.path ?? path;
  const url = req.nextUrl.clone();
  url.pathname = `/sites/${host}${sitePath === '/' ? '' : sitePath}`;
  const requestHeaders = new Headers(req.headers);
  requestHeaders.delete(SITE_LOCALE_HEADER);
  requestHeaders.delete(SITEMAP_LOCALE_HEADER);
  if (parsed) requestHeaders.set(SITE_LOCALE_HEADER, parsed.locale);
  if (listed) requestHeaders.set(SITEMAP_LOCALE_HEADER, listed);
  const res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  // A page cannot set its own response headers, and Next keeps a Cache-Control that is already set.
  const headers = PERSONAL.test(sitePath) ? { 'Cache-Control': 'no-store' } : store ? cacheHeadersOf(store) : {};
  for (const [name, value] of Object.entries(headers)) res.headers.set(name, value);
  return res;
}

// Exact string match against the allow-list: no wildcard, suffix or case folding. Auth is by bearer token, so
// no credentials header; a disallowed origin is simply not granted, and the browser blocks the read.
function applyCors(req: NextRequest, res: NextResponse): void {
  const origin = req.headers.get('origin');
  res.headers.set('Vary', 'Origin');
  if (origin !== null && allowedOrigins().includes(origin)) {
    res.headers.set('Access-Control-Allow-Origin', origin);
  }
}

function preflight(req: NextRequest): NextResponse | null {
  if (req.method !== 'OPTIONS' || !req.headers.has('access-control-request-method')) return null;
  const origin = req.headers.get('origin');
  if (origin === null || !allowedOrigins().includes(origin)) return new NextResponse('Forbidden', { status: 403 });
  const res = new NextResponse(null, { status: 204 });
  res.headers.set('Access-Control-Allow-Origin', origin);
  res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.headers.set('Access-Control-Max-Age', '600');
  res.headers.set('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
  return res;
}

// Set here rather than in next.config headers(): that is evaluated at build time and would freeze META4_ORIGIN.
export async function proxy(req: NextRequest): Promise<NextResponse> {
  const path = req.nextUrl.pathname;
  const isApi = API.test(path);
  const answered = isApi ? preflight(req) : null;
  const res = answered ?? (await route(req));
  if (isApi && !answered) applyCors(req, res);
  const framed = FRAMEABLE.test(path);
  // A file of the library never runs and is never framed, whatever its bytes turn out to be.
  // The maintenance page brings a policy of its own, stricter than this one.
  if (!res.headers.has('Content-Security-Policy')) {
    res.headers.set(
      'Content-Security-Policy',
      MEDIA.test(path)
        ? "sandbox; default-src 'none'; frame-ancestors 'none'"
        : STOCK.test(path)
          ? "default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'"
        : `frame-ancestors ${framed ? allowedOrigins().join(' ') : "'none'"}; frame-src ${EMBED_FRAME_SOURCES.join(' ')}`,
    );
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  // Preview tokens travel in the query string.
  res.headers.set('Referrer-Policy', 'no-referrer');
  if (framed) res.headers.set('X-Robots-Tag', 'noindex');
  if (framed) res.headers.set('Cache-Control', 'no-store');
  return res;
}

export const config = {
  matcher: '/:path*',
};
