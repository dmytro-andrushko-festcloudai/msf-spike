import { getMedia, MEDIA_FILE_HEADERS } from '../../../lib/media';

type Ctx = { params: Promise<{ key: string[] }> };

const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export async function GET(_req: Request, ctx: Ctx): Promise<Response> {
  const { key } = await ctx.params;
  const found = await getMedia().readByKey(key.join('/'));
  if (!found) return NOT_FOUND();
  return new Response(Buffer.from(found.bytes), {
    headers: {
      ...MEDIA_FILE_HEADERS,
      'Content-Type': found.asset.mimeType,
      'Content-Length': String(found.bytes.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
