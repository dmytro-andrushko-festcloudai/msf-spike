import type { Revision } from '@msf/data';
import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { BadRequest, handle, json, localeParam, noContent, readJsonObject, str } from '../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; slug: string }> };

const SOURCES: readonly Revision['source'][] = ['editor', 'agent_generated', 'template'];

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug } = await ctx.params;
    return json(await getData().pages.getDraft(claims.tenantId, storeId, slug, await localeParam(req, claims.tenantId, storeId)));
  });
}

export function PUT(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug } = await ctx.params;
    const locale = await localeParam(req, claims.tenantId, storeId);
    const body = await readJsonObject(req);
    const source = body.source ?? 'editor';
    if (!SOURCES.includes(source as Revision['source'])) throw new BadRequest('Invalid source');
    const rev = await getData().pages.saveDraft(
      claims.tenantId,
      storeId,
      slug,
      locale,
      body.data,
      source as Revision['source'],
      claims.sub,
    );
    return json(rev);
  });
}

export function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug } = await ctx.params;
    const body = await readJsonObject(req);
    const patch = {
      slug: body.slug === undefined ? undefined : str(body.slug, 'slug', 100),
      title: body.title === undefined ? undefined : str(body.title, 'title'),
    };
    return json(await getData().pages.rename(claims.tenantId, storeId, slug, await localeParam(req, claims.tenantId, storeId), patch, claims.sub));
  });
}

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug } = await ctx.params;
    await getData().pages.remove(claims.tenantId, storeId, slug, await localeParam(req, claims.tenantId, storeId), claims.sub);
    return noContent();
  });
}
