import { requireClaims } from '../../../../../../../lib/auth';
import { handle, json } from '../../../../../../../lib/http';
import { getMedia, mediaAssetOf, mediaView } from '../../../../../../../lib/media';

type Ctx = { params: Promise<{ storeId: string; assetId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, assetId } = await ctx.params;
    await mediaAssetOf(claims, storeId, assetId);
    const asset = await getMedia().complete(assetId, claims.tenantId);
    if (asset.status === 'FAILED') {
      const message = asset.reason ?? 'This file cannot be used';
      return json({ error: message, issues: [{ path: 'file', message }], asset: { ...mediaView(asset), status: asset.status } }, 422);
    }
    return json({ asset: { ...mediaView(asset), status: asset.status } });
  });
}
