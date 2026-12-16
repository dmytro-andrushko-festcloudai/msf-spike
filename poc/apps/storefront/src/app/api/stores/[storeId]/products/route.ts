import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { handle, json, readJsonObject } from '../../../../../lib/http';
import { refreshPlatformProducts } from '../../../../../lib/platform-products';
import { revalidateStore } from '../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const { shop, stores } = getData();
    await refreshPlatformProducts(await stores.get(claims.tenantId, storeId));
    return json({
      products: await shop.products(claims.tenantId, storeId),
      nextSku: await shop.nextSku(claims.tenantId, storeId),
    });
  });
}

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const product = await getData().shop.createProduct(claims.tenantId, storeId, await readJsonObject(req));
    revalidateStore(storeId);
    return json(product, 201);
  });
}
