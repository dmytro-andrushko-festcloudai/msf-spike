import { requireClaims } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { handle, json } from '../../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; versionId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, versionId } = await ctx.params;
    return json(await getData().publish.diff(claims.tenantId, storeId, versionId));
  });
}
