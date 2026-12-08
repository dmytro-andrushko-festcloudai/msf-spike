import { toHistory } from '@poc/data';
import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { handle, json } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const data = getData();
    const [runs, versions, currentId] = await Promise.all([
      data.runs.list(claims.tenantId, storeId),
      data.publish.list(claims.tenantId, storeId),
      data.publish.current(claims.tenantId, storeId),
    ]);
    return json(toHistory(runs, versions, currentId));
  });
}
