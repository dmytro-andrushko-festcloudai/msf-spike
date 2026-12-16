import { ConflictError, type SiteTheme } from '@msf/data';
import { revalidateTag } from 'next/cache';
import { requireClaims } from '../../../../lib/auth';
import { getData, getJobs } from '../../../../lib/data';
import { BadRequest, handle, json, noContent, readJsonObject, str } from '../../../../lib/http';
import { bindCollection, checkChoice, readCollectionChoice } from '../../../../lib/seed-collection';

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
    if (body.shopEnabled !== undefined || body.catalogId !== undefined || body.catalogIds !== undefined) {
      if (others.some((v) => v !== undefined)) throw new BadRequest('The shop is changed on its own');
      const choice = readCollectionChoice(body);
      if (choice && body.shopEnabled !== true) throw new BadRequest('A collection needs the online shop');
      if (choice) await checkChoice(choice);
      const patch = {
        shopEnabled: body.shopEnabled as boolean | undefined,
        catalogId: body.catalogId as string | undefined,
        catalogIds: body.catalogIds as string[] | undefined,
      };
      const store = await getData().stores.update(claims.tenantId, storeId, patch, claims.sub);
      const seeded = choice ? await bindCollection(claims.tenantId, storeId, choice) : undefined;
      revalidateTag(`store:${storeId}`, { expire: 0 });
      return json(seeded ? { ...store, seededProducts: seeded } : store);
    }
    if (body.settings !== undefined) {
      if (body.name !== undefined || body.serveType !== undefined || body.theme !== undefined || body.merge !== undefined) {
        throw new BadRequest('settings are changed on their own');
      }
      return json(await getData().stores.updateSettings(claims.tenantId, storeId, body.settings, claims.sub));
    }
    if (body.theme !== undefined) {
      if (body.name !== undefined || body.serveType !== undefined) throw new BadRequest('theme is changed on its own');
      if (body.merge !== undefined) throw new BadRequest('Send the whole theme every time: merging is not supported');
      const { theme } = body;
      if (typeof theme !== 'object' || theme === null || Array.isArray(theme)) throw new BadRequest('Invalid theme');
      return json(await getData().stores.updateTheme(claims.tenantId, storeId, theme as SiteTheme, claims.sub));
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
