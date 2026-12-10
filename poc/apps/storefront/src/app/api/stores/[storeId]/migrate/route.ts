import { MIGRATE_STEP_NAMES, type MigrateStepName, type Tier } from '@msf/data';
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
    let failAt: MigrateStepName | undefined;
    if (body.failAt !== undefined) {
      if (!failAtAllowed()) throw new BadRequest('failAt is not available');
      if (!MIGRATE_STEP_NAMES.includes(body.failAt as MigrateStepName)) throw new BadRequest('Invalid failAt');
      failAt = body.failAt as MigrateStepName;
    }
    const job = await getJobs().migrate(claims.tenantId, storeId, {
      tier: body.tier as Tier,
      failAt,
      createdBy: claims.sub,
    });
    revalidateJobStore(job);
    return json(job, 202);
  });
}
