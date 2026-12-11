import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { handle, json, noContent, readJsonObject } from '../../../../../../lib/http';
import { revalidateStore } from '../../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string; productId: string }> };

export function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, productId } = await ctx.params;
    const product = await getData().shop.updateProduct(claims.tenantId, storeId, productId, await readJsonObject(req));
    revalidateStore(storeId);
    return json(product);
  });
}

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, productId } = await ctx.params;
    await getData().shop.removeProduct(claims.tenantId, storeId, productId);
    revalidateStore(storeId);
    return noContent();
  });
}
