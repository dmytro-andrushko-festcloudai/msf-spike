import { requireClaims } from '../../../../../lib/auth';
import { handle, json } from '../../../../../lib/http';
import { listCollections, omsId } from '../../../../../lib/oms';

type Ctx = { params: Promise<{ workgroupId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    await requireClaims(req);
    const workgroupId = omsId((await ctx.params).workgroupId, 'workgroupId');
    return json({ collections: await listCollections(workgroupId) });
  });
}
