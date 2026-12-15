import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { listForms, removeAllOf } from '../../../../../lib/forms-api';
import { handle } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return listForms(getData(), claims.tenantId, storeId, new URL(req.url));
  });
}

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return removeAllOf(getData(), claims.tenantId, storeId, new URL(req.url));
  });
}
