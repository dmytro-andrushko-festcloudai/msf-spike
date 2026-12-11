import { requireClaims } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { handle, json } from '../../../../../../../lib/http';
import { revalidateStore } from '../../../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string; productId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, productId } = await ctx.params;
    const product = await getData().shop.unlinkProduct(claims.tenantId, storeId, productId);
    revalidateStore(storeId);
    return json(product);
  });
}
