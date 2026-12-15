import { requireClaims } from '../../../../../../../../lib/auth';
import { getData } from '../../../../../../../../lib/data';
import { handle, json, localeParam } from '../../../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; slug: string; revisionId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug, revisionId } = await ctx.params;
    const page = { slug, locale: await localeParam(req, claims.tenantId, storeId) };
    return json(await getData().pages.getRevision(claims.tenantId, storeId, revisionId, page));
  });
}
