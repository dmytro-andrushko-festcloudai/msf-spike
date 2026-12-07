import { NextResponse, type NextRequest } from 'next/server';
import { allowedOrigins } from './lib/frame';
import { normalizeHost } from './lib/host';
import { previewTokenMatches } from './lib/preview';

const PASS_THROUGH = /^\/(?:_next\/|api\/|_editor\/|_blocks\/|_preview\/|block-previews\/|favicon\.ico$)/;
const FRAMEABLE = /^\/(?:_editor|_preview|_blocks)(?:\/|$)/;
const PREVIEW = /^\/_preview(?:\/|$)/;
const PREVIEW_PAGE = /^\/_preview\/([^/]+)\/([^/]+)$/;

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

async function previewAllowed(req: NextRequest): Promise<boolean> {
  const m = PREVIEW_PAGE.exec(req.nextUrl.pathname);
  const storeId = m && decode(m[1]!);
  const slug = m && decode(m[2]!);
  if (!storeId || !slug) return false;
  return previewTokenMatches(storeId, slug, req.nextUrl.searchParams.get('pt'));
}

async function route(req: NextRequest): Promise<NextResponse> {
  const path = req.nextUrl.pathname;
  if (PREVIEW.test(path)) {
    return (await previewAllowed(req)) ? NextResponse.next() : new NextResponse('Forbidden', { status: 403 });
  }
  if (PASS_THROUGH.test(path)) return NextResponse.next();
  const host = normalizeHost(req.headers.get('host'));
  if (!host) return new NextResponse('Not found', { status: 404 });
  const url = req.nextUrl.clone();
  url.pathname = `/sites/${host}${path === '/' ? '' : path}`;
  return NextResponse.rewrite(url);
}

// Set here rather than in next.config headers(): that is evaluated at build time and would freeze META4_ORIGIN.
export async function proxy(req: NextRequest): Promise<NextResponse> {
  const res = await route(req);
  const path = req.nextUrl.pathname;
  const framed = FRAMEABLE.test(path);
  res.headers.set(
    'Content-Security-Policy',
    `frame-ancestors ${framed ? allowedOrigins().join(' ') : "'none'"}`,
  );
  res.headers.set('X-Content-Type-Options', 'nosniff');
  // Preview tokens travel in the query string.
  res.headers.set('Referrer-Policy', 'no-referrer');
  if (framed) res.headers.set('X-Robots-Tag', 'noindex');
  if (PREVIEW.test(path)) res.headers.set('Cache-Control', 'no-store');
  return res;
}

export const config = {
  matcher: '/:path*',
};
