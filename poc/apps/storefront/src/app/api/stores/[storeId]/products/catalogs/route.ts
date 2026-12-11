import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { handle, json, readJsonObject } from '../../../../../../lib/http';
import { revalidateStore } from '../../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const { catalogIds } = await readJsonObject(req);
    const products = await getData().shop.importCatalogs(claims.tenantId, storeId, catalogIds);
    revalidateStore(storeId);
    return json({ products });
  });
}
