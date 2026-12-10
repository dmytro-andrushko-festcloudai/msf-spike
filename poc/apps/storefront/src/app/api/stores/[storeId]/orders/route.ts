import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { handle, json } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return json({ orders: await getData().shop.orders(claims.tenantId, storeId) });
  });
}
