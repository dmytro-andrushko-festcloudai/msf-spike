import { NextResponse, type NextRequest } from 'next/server';
import { normalizeHost } from './lib/host';

export function proxy(req: NextRequest) {
  const host = normalizeHost(req.headers.get('host'));
  if (!host) return new NextResponse('Not found', { status: 404 });
  const url = req.nextUrl.clone();
  url.pathname = `/sites/${host}${req.nextUrl.pathname === '/' ? "" : req.nextUrl.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next/|api/|_editor/|_blocks/|_preview/|block-previews/|favicon\\.ico$).*)'],
};
