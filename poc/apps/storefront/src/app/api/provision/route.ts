import { STEP_NAMES, type StepName, type Tier } from '@poc/data';
import { requireClaims } from '../../../lib/auth';
import { getJobs } from '../../../lib/data';
import { BadRequest, handle, json, readJsonObject } from '../../../lib/http';
import { revalidateJobStore } from '../../../lib/jobs-http';

// `next start` runs with NODE_ENV=production, so the e2e server opts in explicitly.
const failAtAllowed = () => process.env.NODE_ENV !== 'production' || process.env.POC_ALLOW_FAIL_AT === '1';

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const body = await readJsonObject(req);
    let failAt: StepName | undefined;
    if (body.failAt !== undefined) {
      if (!failAtAllowed()) throw new BadRequest('failAt is not available');
      if (!STEP_NAMES.includes(body.failAt as StepName)) throw new BadRequest('Invalid failAt');
      failAt = body.failAt as StepName;
    }
    const job = await getJobs().start(claims.tenantId, {
      name: body.name as string,
      subdomain: body.subdomain as string,
      templateId: body.templateId as string,
      tier: body.tier as Tier | undefined,
      failAt,
      createdBy: claims.sub,
    });
    revalidateJobStore(job);
    return json(job, 202);
  });
}
