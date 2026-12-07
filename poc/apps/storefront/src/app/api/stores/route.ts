import { requireClaims } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { handle, json } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    return json({ stores: await getData().stores.list(claims.tenantId) });
  });
}
