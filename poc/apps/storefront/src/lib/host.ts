const LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

export function normalizeHost(raw: string | null): string | null {
  if (!raw) return null;
  let host = raw.trim().toLowerCase();
  host = host.replace(/:\d+$/, '');
  host = host.replace(/\.$/, '');
  if (!host || host.length > 253) return null;
  return host.split('.').every((l) => LABEL.test(l)) ? host : null;
}
