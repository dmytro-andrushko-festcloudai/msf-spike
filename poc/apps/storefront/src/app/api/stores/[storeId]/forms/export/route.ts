import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { exportForm } from '../../../../../../lib/forms-api';
import { handle } from '../../../../../../lib/http';

export function GET(req: Request, ctx: { params: Promise<{ storeId: string }> }): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return exportForm(getData(), claims.tenantId, storeId, new URL(req.url));
  });
}
