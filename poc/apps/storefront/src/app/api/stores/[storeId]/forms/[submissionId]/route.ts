import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { removeOne, setStatusOf } from '../../../../../../lib/forms-api';
import { handle, json, readJsonObject } from '../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; submissionId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, submissionId } = await ctx.params;
    return json(await getData().forms.open(claims.tenantId, storeId, submissionId));
  });
}

export function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, submissionId } = await ctx.params;
    return setStatusOf(getData(), claims.tenantId, storeId, submissionId, await readJsonObject(req));
  });
}

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, submissionId } = await ctx.params;
    return removeOne(getData(), claims.tenantId, storeId, submissionId, new URL(req.url));
  });
}
