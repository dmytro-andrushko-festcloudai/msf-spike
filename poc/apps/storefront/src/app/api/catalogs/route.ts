import { requireClaims } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { handle, json } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    await requireClaims(req);
    const data = getData();
    const catalogs = await data.catalog.list();
    return json({
      catalogs: await Promise.all(
        catalogs.map(async (c) => ({ ...c, productCount: (await data.catalog.products(c.id)).length })),
      ),
    });
  });
}
