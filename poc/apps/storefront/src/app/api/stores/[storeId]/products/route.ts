import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { handle, json } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return json({ products: await getData().shop.products(claims.tenantId, storeId) });
  });
}
