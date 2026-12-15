import { requireClaims } from '../../../../../../../../../lib/auth';
import { getData } from '../../../../../../../../../lib/data';
import { handle, json, localeParam, readJsonObject, str } from '../../../../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; slug: string; revisionId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug, revisionId } = await ctx.params;
    const page = { slug, locale: await localeParam(req, claims.tenantId, storeId) };
    const body = (await req.clone().text()) === '' ? {} : await readJsonObject(req);
    const basedOnId = body.basedOnId === undefined ? undefined : str(body.basedOnId, 'basedOnId');
    const rev = await getData().pages.restoreRevision(claims.tenantId, storeId, revisionId, claims.sub, {
      page,
      ...(basedOnId === undefined ? {} : { basedOnId }),
    });
    return json(rev, 201);
  });
}
