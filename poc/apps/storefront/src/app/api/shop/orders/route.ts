import { NotFoundError } from '@msf/data';
import { normalizeHost } from '../../../../lib/host';
import { getData } from '../../../../lib/data';
import { BadRequest, handle, json, readJsonObject } from '../../../../lib/http';
import { refuseWhileClosed, refuseWhileUnpublished } from '../../../../lib/maintenance';
import { refreshPlatformProducts } from '../../../../lib/platform-products';
import { resolveSite } from '../../../../lib/site';

// Public and same-origin: the site is the Host the storefront answers on, and the request carries no token.
export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const host = normalizeHost(req.headers.get('host'));
    if (!host) throw new BadRequest('Invalid host');
    const site = await resolveSite(host);
    if (!site) throw new NotFoundError(`No site for ${host}`);
    const data = getData();
    const store = await data.stores.get(site.tenantId, site.storeId);
    const unpublished = await refuseWhileUnpublished(store, data);
    if (unpublished) return unpublished;
    const closed = await refuseWhileClosed(store, 'json', data);
    if (closed) return closed;
    if (!store.shopEnabled) throw new NotFoundError(`Site ${host} has no shop`);
    await refreshPlatformProducts(store, { force: true });
    const order = await data.shop.placeOrder(site.tenantId, site.storeId, await readJsonObject(req));
    return json({ number: order.number, total: order.total, token: order.token }, 201);
  });
}
