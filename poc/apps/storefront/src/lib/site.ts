import { getData } from './data';
import { normalizeHost } from './host';
import { siteOrigin } from './seo';

export async function resolveSite(rawHost: string) {
  const host = normalizeHost(decodeURIComponent(rawHost));
  if (!host || host !== decodeURIComponent(rawHost)) return null;
  return getData().domains.resolve(host);
}

export function originOf(req: Request, fallbackHost: string) {
  return siteOrigin(req.headers.get('host'), req.headers.get('x-forwarded-proto'), fallbackHost);
}
