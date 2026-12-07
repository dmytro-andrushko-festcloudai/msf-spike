import { getData } from './data';
import { normalizeHost } from './host';

export const DEFAULT_LOCALE = 'uk';

export async function resolveSite(rawHost: string) {
  const host = normalizeHost(decodeURIComponent(rawHost));
  if (!host || host !== decodeURIComponent(rawHost)) return null;
  return getData().domains.resolve(host);
}

export function originOf(req: Request, fallbackHost: string) {
  const raw = req.headers.get('host')?.toLowerCase().replace(/\.(?=:|$)/, '');
  return `${req.headers.get('x-forwarded-proto') ?? 'http'}://${raw ?? fallbackHost}`;
}
