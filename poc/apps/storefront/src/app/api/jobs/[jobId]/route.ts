import { requireClaims } from '../../../../lib/auth';
import { getJobs } from '../../../../lib/data';
import { handle, json } from '../../../../lib/http';

type Ctx = { params: Promise<{ jobId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { jobId } = await ctx.params;
    return json(await getJobs().get(claims.tenantId, jobId));
  });
}
