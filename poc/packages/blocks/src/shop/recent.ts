const STORAGE_KEY = 'msf:recent';
export const MAX_RECENT = 12;
const MAX_ID = 200;

const isId = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= MAX_ID;

/** The ids the visitor opened lately, newest first. Whatever else is stored is thrown away. */
export function parseRecent(raw: string | null): string[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return [...new Set(parsed.filter(isId))].slice(0, MAX_RECENT);
}

export function addRecent(list: string[], id: string): string[] {
  if (!isId(id)) return list;
  return [id, ...list.filter((x) => x !== id)].slice(0, MAX_RECENT);
}

export function readRecent(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseRecent(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

export function recordRecent(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(addRecent(readRecent(), id)));
  } catch {
    // A browser that keeps nothing simply has no recent products.
  }
}
