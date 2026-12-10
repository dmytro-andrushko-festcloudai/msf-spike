import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { revalidateTag } from 'next/cache';
import { handle, json, readJsonObject } from '../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; productId: string }> };

export function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, productId } = await ctx.params;
    const patch = await readJsonObject(req);
    const data = getData();
    const product = await data.shop.updateProduct(claims.tenantId, storeId, productId, patch);
    revalidateTag(`store:${storeId}`, { expire: 0 });
    if (patch.shared !== undefined) {
      const store = await data.stores.get(claims.tenantId, storeId);
      for (const other of await data.stores.list(claims.tenantId)) {
        if (store.collectionId !== '' && other.collectionId === store.collectionId) revalidateTag(`store:${other.id}`, { expire: 0 });
      }
    }
    return json(product);
  });
}
