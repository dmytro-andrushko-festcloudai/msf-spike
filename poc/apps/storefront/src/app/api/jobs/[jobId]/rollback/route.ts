import { requireClaims } from '../../../../../lib/auth';
import { getJobs } from '../../../../../lib/data';
import { handle, json } from '../../../../../lib/http';
import { revalidateJobStore } from '../../../../../lib/jobs-http';

type Ctx = { params: Promise<{ jobId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { jobId } = await ctx.params;
    const job = await getJobs().rollback(claims.tenantId, jobId);
    revalidateJobStore(job);
    return json(job);
  });
}
