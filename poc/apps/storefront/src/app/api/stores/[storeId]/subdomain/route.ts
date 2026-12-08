import { SUBDOMAIN_STEP_NAMES, type SubdomainStepName } from '@poc/data';
import { requireClaims } from '../../../../../lib/auth';
import { getJobs } from '../../../../../lib/data';
import { BadRequest, handle, json, readJsonObject } from '../../../../../lib/http';
import { failAtAllowed, revalidateJobStore } from '../../../../../lib/jobs-http';

type Ctx = { params: Promise<{ storeId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const body = await readJsonObject(req);
    let failAt: SubdomainStepName | undefined;
    if (body.failAt !== undefined) {
      if (!failAtAllowed()) throw new BadRequest('failAt is not available');
      if (!SUBDOMAIN_STEP_NAMES.includes(body.failAt as SubdomainStepName)) throw new BadRequest('Invalid failAt');
      failAt = body.failAt as SubdomainStepName;
    }
    const job = await getJobs().changeSubdomain(claims.tenantId, storeId, {
      subdomain: body.subdomain as string,
      failAt,
      createdBy: claims.sub,
    });
    revalidateJobStore(job);
    return json(job, 202);
  });
}
