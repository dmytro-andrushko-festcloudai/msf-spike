import { NextResponse, type NextRequest } from 'next/server';
import { publicCacheHeaders } from './lib/cache-policy';
import { EMBED_FRAME_SOURCES } from '@msf/block-schema';
import { allowedOrigins } from './lib/frame';
import { normalizeHost } from './lib/host';
import { blocksTokenValid, previewTokenMatches } from './lib/preview';

const RESERVED = '_(?:blocks|preview)(?:\\/|$)';
const PASS_THROUGH = new RegExp(`^\\/(?:_next\\/|api\\/|${RESERVED}|media\\/|block-previews\\/|block-icons\\/|block-assets\\/|bench\\/|favicon\\.ico$)`);
const MEDIA = /^\/media\//;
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

async function route(req: NextRequest): Promise<NextResponse> {
  const path = req.nextUrl.pathname;
  if (PREVIEW.test(path)) {
    return (await pageAllowed(req, PREVIEW_PAGE, previewTokenMatches))
      ? NextResponse.next()
      : new NextResponse('Forbidden', { status: 403 });
  }
  if (BLOCKS.test(path)) {
    return (await blocksTokenValid(req.nextUrl.searchParams.get('pt')))
      ? NextResponse.next()
      : new NextResponse('Forbidden', { status: 403 });
  }
  if (PASS_THROUGH.test(path)) return NextResponse.next();
  const host = normalizeHost(req.headers.get('host'));
  if (!host) return new NextResponse('Not found', { status: 404 });
  const url = req.nextUrl.clone();
  url.pathname = `/sites/${host}${path === '/' ? '' : path}`;
  const res = NextResponse.rewrite(url);
  // A page cannot set its own response headers, and Next keeps a Cache-Control that is already set.
  const headers = PERSONAL.test(path) ? { 'Cache-Control': 'no-store' } : ((await publicCacheHeaders(host)) ?? {});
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
  res.headers.set(
    'Content-Security-Policy',
    MEDIA.test(path)
      ? "sandbox; default-src 'none'; frame-ancestors 'none'"
      : `frame-ancestors ${framed ? allowedOrigins().join(' ') : "'none'"}; frame-src ${EMBED_FRAME_SOURCES.join(' ')}`,
  );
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
