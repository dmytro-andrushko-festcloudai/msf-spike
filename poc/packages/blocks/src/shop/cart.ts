import { isSafeHrefValue } from '@msf/block-schema';

export interface CartLine {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  /** Only shown in the cart; the order is priced by the server from the product id. */
  imageUrl?: string;
  compareAtPrice?: number;
}

const STORAGE_KEY = 'msf.cart';
export const CART_EVENT = 'msf:cart';
const MAX_QUANTITY = 99;

const isLine = (v: unknown): v is CartLine => {
  if (typeof v !== 'object' || v === null) return false;
  const l = v as Record<string, unknown>;
  return (
    typeof l.productId === 'string' &&
    l.productId !== '' &&
    typeof l.name === 'string' &&
    typeof l.price === 'number' &&
    Number.isFinite(l.price) &&
    Number.isInteger(l.quantity) &&
    (l.quantity as number) >= 1 &&
    (l.quantity as number) <= MAX_QUANTITY
  );
};

export function parseCart(raw: string | null): CartLine[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  // An order with a repeated product is refused, so a tampered cart must not carry one.
  return parsed
    .filter(isLine)
    .filter((l) => !seen.has(l.productId) && seen.add(l.productId))
    .map(withDisplayFields);
}

/** The picture and the old price come from storage the visitor can edit, so a bad one is dropped and the line stays. */
function withDisplayFields(l: CartLine): CartLine {
  const { imageUrl, compareAtPrice, ...rest } = l;
  return {
    ...rest,
    ...(typeof imageUrl === 'string' && isSafeHrefValue(imageUrl) ? { imageUrl } : {}),
    ...(typeof compareAtPrice === 'number' && Number.isFinite(compareAtPrice) && compareAtPrice > 0 ? { compareAtPrice } : {}),
  };
}

export function addLine(lines: CartLine[], item: Omit<CartLine, 'quantity'>, quantity = 1): CartLine[] {
  const added = Math.min(MAX_QUANTITY, Math.max(1, Math.floor(quantity)));
  const existing = lines.find((l) => l.productId === item.productId);
  if (!existing) return [...lines, { ...item, quantity: added }];
  return lines.map((l) =>
    l.productId === item.productId ? { ...item, quantity: Math.min(MAX_QUANTITY, l.quantity + added) } : l,
  );
}

export function setQuantity(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  const next = Math.min(MAX_QUANTITY, Math.floor(quantity));
  if (next < 1) return lines.filter((l) => l.productId !== productId);
  return lines.map((l) => (l.productId === productId ? { ...l, quantity: next } : l));
}

export function cartTotal(lines: CartLine[]): number {
  const sum = lines.reduce((acc, l) => acc + l.price * l.quantity, 0);
  return Math.round(sum * 100) / 100;
}

export function readCart(): CartLine[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseCart(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

export function writeCart(lines: CartLine[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event(CART_EVENT));
}
