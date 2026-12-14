const STORAGE_KEY = 'msf:wishlist';
export const MAX_WISHLIST = 200;
const MAX_ID = 200;

const isId = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= MAX_ID;

export function parseWishlist(raw: string | null): string[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return [...new Set(parsed.filter(isId))].slice(0, MAX_WISHLIST);
}

export function toggleWishlistId(list: string[], id: string): string[] {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return list.length >= MAX_WISHLIST ? list : [...list, id];
}

export function readWishlist(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseWishlist(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

export function writeWishlist(list: string[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}
