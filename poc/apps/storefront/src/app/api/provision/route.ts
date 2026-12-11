import { STEP_NAMES, type StepName, type Tier } from '@msf/data';
import { requireClaims } from '../../../lib/auth';
import { getJobs } from '../../../lib/data';
import { BadRequest, handle, json, readJsonObject } from '../../../lib/http';
import { failAtAllowed, revalidateJobStore } from '../../../lib/jobs-http';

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
      catalogId: body.catalogId as string | undefined,
      catalogIds: body.catalogIds as string[] | undefined,
      shopEnabled: body.shopEnabled as boolean | undefined,
      createdBy: claims.sub,
    });
    revalidateJobStore(job);
    return json(job, 202);
  });
}
