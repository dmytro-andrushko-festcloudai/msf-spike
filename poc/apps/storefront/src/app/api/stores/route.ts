import { requireClaims } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { handle, json } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const data = getData();
    const [stores, summaries] = await Promise.all([
      data.stores.list(claims.tenantId),
      data.stores.summaries(claims.tenantId),
    ]);
    return json({ stores: stores.map((s) => ({ ...s, summary: summaries[s.id] })) });
  });
}
