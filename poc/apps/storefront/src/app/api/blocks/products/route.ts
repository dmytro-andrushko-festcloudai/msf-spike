import { getData } from '../../../../lib/data';
import { refuseWhileClosed } from '../../../../lib/maintenance';
import { resolveSite } from '../../../../lib/site';
import { normalizeHost } from '../../../../lib/host';
import { BadRequest, handle, json } from '../../../../lib/http';

const COLLECTION_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Public on purpose: canvas data for the editor only; the storefront renders products server-side. The catalog is not
// kept per site, so the answer cannot be scoped to the host's site; only a closed site is refused.
export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const host = normalizeHost(req.headers.get('host'));
    const site = host ? await resolveSite(host) : null;
    if (site) {
      const closed = await refuseWhileClosed(await getData().stores.get(site.tenantId, site.storeId), 'json');
      if (closed) return closed;
    }
    const collectionId = new URL(req.url).searchParams.get('collectionId') ?? '';
    if (collectionId.length > 64 || !COLLECTION_ID_RE.test(collectionId)) throw new BadRequest('Invalid collectionId');
    return json({ products: await getData().catalog.products(collectionId) });
  });
}
