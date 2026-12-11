import { ConflictError } from '@msf/data';
import { revalidateTag } from 'next/cache';
import { requireClaims } from '../../../../lib/auth';
import { getData, getJobs } from '../../../../lib/data';
import { BadRequest, handle, json, noContent, readJsonObject, str } from '../../../../lib/http';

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
    const others = [body.name, body.serveType, body.theme, body.merge, body.settings];
    if (body.catalogId !== undefined && others.some((v) => v !== undefined)) throw new BadRequest('catalogId is changed on its own');
    if (body.extraCatalogIds !== undefined) {
      if (others.some((v) => v !== undefined) || body.catalogId !== undefined) throw new BadRequest('extraCatalogIds is changed on its own');
      if (!Array.isArray(body.extraCatalogIds)) throw new BadRequest('Invalid extraCatalogIds');
      const store = await getData().stores.update(claims.tenantId, storeId, { extraCatalogIds: body.extraCatalogIds as string[] }, claims.sub);
      revalidateTag(`store:${storeId}`, { expire: 0 });
      return json(store);
    }
    if (body.settings !== undefined) {
      if (body.name !== undefined || body.serveType !== undefined || body.theme !== undefined || body.merge !== undefined) {
        throw new BadRequest('settings are changed on their own');
      }
      return json(await getData().stores.updateSettings(claims.tenantId, storeId, body.settings, claims.sub));
    }
    if (body.theme !== undefined) {
      if (body.name !== undefined || body.serveType !== undefined) throw new BadRequest('theme is changed on its own');
      const { theme, merge } = body;
      if (typeof theme !== 'object' || theme === null || Array.isArray(theme)) throw new BadRequest('Invalid theme');
      if (merge !== undefined && typeof merge !== 'boolean') throw new BadRequest('Invalid merge');
      return json(await getData().stores.updateTheme(claims.tenantId, storeId, theme as Record<string, string>, claims.sub, { merge }));
    }
    if (body.catalogId !== undefined) {
      if (typeof body.catalogId !== 'string') throw new BadRequest('Invalid catalogId');
      const store = await getData().stores.update(claims.tenantId, storeId, { catalogId: body.catalogId }, claims.sub);
      revalidateTag(`store:${storeId}`, { expire: 0 });
      return json(store);
    }
    const patch: { name?: string; serveType?: 'dynamic' } = {};
    if (body.name !== undefined || body.serveType === undefined) patch.name = str(body.name, 'name');
    if (body.serveType !== undefined) {
      if (body.serveType !== 'dynamic') throw new BadRequest('Invalid serveType');
      patch.serveType = body.serveType;
    }
    const store = await getData().stores.update(claims.tenantId, storeId, patch, claims.sub);
    if (patch.serveType) revalidateTag(`store:${storeId}`, { expire: 0 });
    return json(store);
  });
}
