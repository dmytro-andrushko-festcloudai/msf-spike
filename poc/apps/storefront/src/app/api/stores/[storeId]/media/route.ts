import { ValidationError } from '@msf/data';
import { requireClaims } from '../../../../../lib/auth';
import { BadRequest, handle, json, readJsonObject, str } from '../../../../../lib/http';
import { getMedia, mediaSiteOf, mediaView } from '../../../../../lib/media';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    await mediaSiteOf(claims, storeId);
    const query = new URL(req.url).searchParams.get('query') ?? undefined;
    const assets = await getMedia().list(claims.tenantId, storeId, query?.slice(0, 100));
    return json({ assets: assets.map(mediaView) });
  });
}

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    await mediaSiteOf(claims, storeId);
    const body = await readJsonObject(req);
    const sizeBytes = body.sizeBytes;
    if (typeof sizeBytes !== 'number') throw new BadRequest('Invalid sizeBytes');
    try {
      const ticket = await getMedia().createUpload({
        tenantId: claims.tenantId,
        websiteId: storeId,
        filename: str(body.filename, 'filename', 255),
        mimeType: str(body.mimeType, 'mimeType', 100),
        sizeBytes,
      });
      return json(ticket, 201);
    } catch (e) {
      if (e instanceof ValidationError && e.issues.length === 0) throw new ValidationError(e.message, [{ path: 'file', message: e.message }]);
      throw e;
    }
  });
}
