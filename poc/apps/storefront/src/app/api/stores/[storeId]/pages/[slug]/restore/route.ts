import { requireClaims } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { handle, json, localeParam } from '../../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; slug: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug } = await ctx.params;
    return json(await getData().pages.restorePage(claims.tenantId, storeId, slug, await localeParam(req, claims.tenantId, storeId), claims.sub), 201);
  });
}
