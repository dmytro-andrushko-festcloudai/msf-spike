import { revalidateTag } from 'next/cache';
import { requireClaims } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { handle, json } from '../../../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string; versionId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, versionId } = await ctx.params;
    await getData().publish.rollback(claims.tenantId, storeId, versionId, claims.sub);
    revalidateTag(`store:${storeId}`, { expire: 0 });
    return json({ ok: true });
  });
}
