import { requireClaims } from '../../../lib/auth';
import { handle, json } from '../../../lib/http';
import { listWorkgroups } from '../../../lib/oms';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    await requireClaims(req);
    return json({ workgroups: await listWorkgroups() });
  });
}
