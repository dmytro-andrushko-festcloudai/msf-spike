import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { handle, json, readJsonObject, str } from '../../../../../../lib/http';
import { revalidateStore } from '../../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const from = str(new URL(req.url).searchParams.get('from'), 'from');
    return json({ products: await getData().shop.importable(claims.tenantId, storeId, from) });
  });
}

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const { sourceStoreId, productIds } = await readJsonObject(req);
    const from = str(sourceStoreId, 'sourceStoreId');
    const products = await getData().shop.importProducts(claims.tenantId, storeId, from, productIds);
    revalidateStore(storeId);
    return json({ products });
  });
}
