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
    if (claims.role === 'platform') await getData().stores.ownerOf(storeId);
    else await getData().stores.get(claims.tenantId, storeId);
    const published = await getData().pages.getPublished(storeId, slug, localeParam(req));
    if (!published) throw new NotFoundError('Page is not published');
    return json({ data: published.data, theme: published.theme });
  });
}
