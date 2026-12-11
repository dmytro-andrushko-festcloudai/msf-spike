import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { handle, json, readJsonObject } from '../../../../../../lib/http';
import { revalidateStore } from '../../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return json({ products: await getData().shop.platformProducts(claims.tenantId, storeId) });
  });
}

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const { productIds } = await readJsonObject(req);
    const products = await getData().shop.addPlatformProducts(claims.tenantId, storeId, productIds);
    revalidateStore(storeId);
    return json({ products });
  });
}
