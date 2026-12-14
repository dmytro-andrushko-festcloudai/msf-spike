import { requireClaims } from '../../../../../../lib/auth';
import { handle, noContent } from '../../../../../../lib/http';
import { getMedia, mediaAssetOf } from '../../../../../../lib/media';

type Ctx = { params: Promise<{ storeId: string; assetId: string }> };

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, assetId } = await ctx.params;
    await mediaAssetOf(claims, storeId, assetId);
    await getMedia().remove(assetId, claims.tenantId);
    return noContent();
  });
}
