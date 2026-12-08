import { ConflictError } from '@poc/data';
import { revalidateTag } from 'next/cache';
import { requireClaims } from '../../../../lib/auth';
import { getData, getJobs } from '../../../../lib/data';
import { handle, json, noContent, readJsonObject, str } from '../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const data = getData();
    await data.stores.get(claims.tenantId, storeId);
    const jobs = await getJobs().list(claims.tenantId);
    if (jobs.some((j) => j.storeId === storeId && (j.status === 'running' || j.status === 'pending'))) {
      throw new ConflictError(`Store ${storeId} has a job in progress`);
    }
    await data.stores.remove(claims.tenantId, storeId);
    revalidateTag(`store:${storeId}`, { expire: 0 });
    return noContent();
  });
}

export function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const body = await readJsonObject(req);
    return json(await getData().stores.rename(claims.tenantId, storeId, str(body.name, 'name'), claims.sub));
  });
}
