const DEFAULT_META4_ORIGIN = 'http://localhost:4209';

export function allowedOrigins(): string[] {
  const raw = process.env.META4_ORIGIN;
  const list = (raw ? raw.split(',') : [DEFAULT_META4_ORIGIN])
    .map((o) => o.trim())
    .filter((o) => o && o !== '*');
  return list.length ? list : [DEFAULT_META4_ORIGIN];
}

// Client code must pass `allowed` from the server: META4_ORIGIN is not exposed to the browser bundle.
export function isAllowedParent(origin: string, allowed: readonly string[] = allowedOrigins()): boolean {
  return origin !== '' && origin !== 'null' && origin !== '*' && allowed.includes(origin);
}
