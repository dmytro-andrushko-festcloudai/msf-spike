import { STEP_NAMES, type StepName, type Tier } from '@msf/data';
import { requireClaims } from '../../../lib/auth';
import { getJobs } from '../../../lib/data';
import { BadRequest, handle, json, readJsonObject } from '../../../lib/http';
import { failAtAllowed, revalidateJobStore } from '../../../lib/jobs-http';
import { bindCollection, checkChoice, readCollectionChoice } from '../../../lib/seed-collection';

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
    const choice = readCollectionChoice(body);
    if (choice && body.shopEnabled !== true) throw new BadRequest('A collection needs the online shop');
    if (choice) await checkChoice(choice);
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
    const seeded = choice && job.status === 'done' && job.storeId ? await bindCollection(claims.tenantId, job.storeId, choice) : undefined;
    revalidateJobStore(job);
    return json(seeded ? { ...job, seededProducts: seeded } : job, 202);
  });
}
