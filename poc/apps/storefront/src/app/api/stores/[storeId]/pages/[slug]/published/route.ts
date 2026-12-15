import { NotFoundError } from '@msf/data';
import { requireClaims } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { handle, json, localeParam } from '../../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; slug: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug } = await ctx.params;
    // getPublished takes no tenant, so the ownership check has to happen here.
    const tenantId = claims.role === 'platform' ? await getData().stores.ownerOf(storeId) : claims.tenantId;
    await getData().stores.get(tenantId, storeId);
    const published = await getData().pages.getPublished(storeId, slug, await localeParam(req, tenantId, storeId));
    if (!published) throw new NotFoundError('Page is not published');
    return json({ data: published.data, theme: published.theme });
  });
}
