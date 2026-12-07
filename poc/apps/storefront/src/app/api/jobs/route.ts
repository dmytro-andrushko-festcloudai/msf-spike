import { requireClaims } from '../../../lib/auth';
import { getJobs } from '../../../lib/data';
import { handle, json } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    return json({ jobs: await getJobs().list(claims.tenantId) });
  });
}
