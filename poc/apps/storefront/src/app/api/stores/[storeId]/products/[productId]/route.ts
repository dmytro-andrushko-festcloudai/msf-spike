import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { handle, json, readJsonObject } from '../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; productId: string }> };

export function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, productId } = await ctx.params;
    const patch = await readJsonObject(req);
    return json(await getData().shop.updateProduct(claims.tenantId, storeId, productId, patch));
  });
}
