import { requireClaims } from '../../../../../../lib/auth';
import { handle, json, noContent } from '../../../../../../lib/http';
import { getMedia, mediaAssetOf, mediaUsage } from '../../../../../../lib/media';

type Ctx = { params: Promise<{ storeId: string; assetId: string }> };

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, assetId } = await ctx.params;
    const asset = await mediaAssetOf(claims, storeId, assetId);
    if (new URL(req.url).searchParams.get('confirm') !== '1') {
      const usedIn = await mediaUsage(claims, storeId, asset);
      if (usedIn.length > 0) {
        const pages = usedIn.length === 1 ? '1 page' : `${usedIn.length} pages`;
        return json({ error: `This image is used on ${pages}. Delete it anyway?`, usedIn }, 409);
      }
    }
    await getMedia().remove(assetId, claims.tenantId);
    return noContent();
  });
}
