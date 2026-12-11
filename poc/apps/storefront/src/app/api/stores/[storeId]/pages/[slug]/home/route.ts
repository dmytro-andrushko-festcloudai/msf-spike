import { requireClaims } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { handle, noContent } from '../../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; slug: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, slug } = await ctx.params;
    await getData().pages.setHome(claims.tenantId, storeId, slug, claims.sub);
    return noContent();
  });
}
