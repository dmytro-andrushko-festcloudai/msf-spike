import { requireClaims } from '../../../../../../lib/auth';
import { cancelSiteRun } from '../../../../../../lib/agent';
import { handle, json } from '../../../../../../lib/http';

type Ctx = { params: Promise<{ runId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { runId } = await ctx.params;
    return json(cancelSiteRun(claims.tenantId, runId), 202);
  });
}
