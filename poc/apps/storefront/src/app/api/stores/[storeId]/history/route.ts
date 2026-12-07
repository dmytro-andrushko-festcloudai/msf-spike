import { buildHistory } from '@poc/data';
import { requireClaims } from '../../../../../lib/auth';
import { getData, getJobs } from '../../../../../lib/data';
import { handle, json } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const [versions, jobs] = await Promise.all([
      getData().publish.list(claims.tenantId, storeId),
      getJobs().list(claims.tenantId),
    ]);
    return json({ runs: buildHistory(storeId, versions, jobs) });
  });
}
