import { requireClaims } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { handle, json } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    await requireClaims(req);
    return json({ catalogs: await getData().catalog.list() });
  });
}
