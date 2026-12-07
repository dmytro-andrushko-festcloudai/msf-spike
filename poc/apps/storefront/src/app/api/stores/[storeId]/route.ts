import { requireClaims } from '../../../../lib/auth';
import { getData } from '../../../../lib/data';
import { handle, noContent } from '../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    await getData().stores.remove(claims.tenantId, storeId);
    return noContent();
  });
}
