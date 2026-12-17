import { Href } from '@msf/block-schema';
import { ValidationError } from './errors';
import { productPictureFor } from './product-pictures';
import { parseAmount, parsePricePatch, resolvePrice, siteCurrency, type PricePatch } from './prices';
import type { AdminProduct, Product, ProductPrice, ShopProduct, Store, StoreProduct } from './types';

/** `base`, or a variant of it no product of the site has or had. */
export function freeId(base: string, rows: StoreProduct[], retired: Record<string, string> = {}): string {
  let id = base;
  for (let n = 2; Object.hasOwn(retired, id) || rows.some((r) => r.id === id); n++) id = `${base}~${n}`;
  return id;
}

export function adminProduct(products: Product[], row: StoreProduct, prices: ProductPrice[], currency: string): AdminProduct {
  const platform = row.platformProductId ? products.find((p) => p.id === row.platformProductId) : undefined;
  const custom = platform
    ? {
        ...(row.title === undefined ? {} : { title: row.title }),
        ...(row.description === undefined ? {} : { description: row.description }),
        ...(row.imageUrl === undefined ? {} : { imageUrl: row.imageUrl }),
      }
    : {};
  const { price, compareAt } = resolvePrice(row, prices, currency);
  return {
    id: row.id,
    sku: platform?.sku ?? row.sku ?? '',
    name: row.title ?? platform?.name ?? '',
    description: row.description ?? platform?.description ?? '',
    imageUrl: row.imageUrl ?? platform?.imageUrl ?? '',
    price,
    visible: !row.hidden,
    ...(compareAt ? { compareAt } : {}),
    // A photo of the site's own replaces the platform's set.
    ...(platform?.images && row.imageUrl === undefined ? { images: platform.images } : {}),
    ...(platform?.stock === undefined ? {} : { stock: platform.stock }),
    catalogId: platform?.collectionId ?? '',
    ...(row.platformProductId === undefined ? {} : { platformProductId: row.platformProductId }),
    ...(platform ? { platform: { title: platform.name, description: platform.description, imageUrl: platform.imageUrl } } : {}),
    custom,
  };
}

/** The shop's products in the order they were added; a linked one the platform no longer has is left out. */
export function listProducts(store: Pick<Store, 'shopEnabled' | 'settings'>, rows: StoreProduct[], products: Product[], prices: ProductPrice[]): AdminProduct[] {
  if (!store.shopEnabled) return [];
  const known = new Set(products.map((p) => p.id));
  const currency = siteCurrency(store.settings);
  return rows.filter((r) => !r.platformProductId || known.has(r.platformProductId)).map((r) => adminProduct(products, r, prices, currency));
}

/** What the storefront reads: the resolved amount as a plain number, and a stand-in picture for a product with none. */
export function toShopProduct({ price, compareAt, catalogId: __, platformProductId: ___, platform: ____, custom: _____, ...rest }: AdminProduct): ShopProduct {
  return { ...rest, imageUrl: rest.imageUrl || productPictureFor(rest.id), price: price.amount, currency: price.currency, ...(compareAt ? { compareAtPrice: compareAt.amount } : {}) };
}

/** Whether the site has a product by this platform id or SKU, ignoring case. */
export function hasProduct(rows: StoreProduct[], products: Product[], p: { sku: string; platformProductId?: string }): boolean {
  const sku = p.sku.toLowerCase();
  const skuOf = (r: StoreProduct) => (r.platformProductId ? products.find((x) => x.id === r.platformProductId)?.sku : r.sku) ?? '';
  return rows.some(
    (r) => (p.platformProductId !== undefined && r.platformProductId === p.platformProductId) || skuOf(r).toLowerCase() === sku,
  );
}

/** Own SKUs of the site and every platform SKU, lowercased. */
export const takenSkus = (rows: StoreProduct[], products: Product[]): Set<string> =>
  new Set([...rows.flatMap((r) => r.sku ?? []), ...products.map((p) => p.sku)].map((sku) => sku.toLowerCase()));

export function nextOwnSku(taken: Set<string>): string {
  let n = Math.max(0, ...[...taken].map((sku) => Number(/^own-(\d+)$/.exec(sku)?.[1] ?? 0)));
  let sku: string;
  do sku = `OWN-${String(++n).padStart(3, '0')}`;
  while (taken.has(sku.toLowerCase()));
  return sku;
}

type Rule<T> = (value: unknown, key: string) => T;

const text =
  (max: number): Rule<string> =>
  (value, key) => {
    if (typeof value !== 'string' || value.trim().length > max) throw new ValidationError(`Invalid ${key}`);
    return value.trim();
  };

const required =
  (max: number): Rule<string> =>
  (value, key) => {
    const trimmed = text(max)(value, key);
    if (!trimmed) throw new ValidationError(`Invalid ${key}`);
    return trimmed;
  };

const image: Rule<string> = (value, key) => {
  if (value === '') return '';
  if (typeof value !== 'string' || !Href.safeParse(value).success) throw new ValidationError(`Invalid ${key}`);
  return value;
};

const price: Rule<number> = parseAmount;
const compareAt: Rule<number> = parseAmount;

const flag: Rule<boolean> = (value, key) => {
  if (typeof value !== 'boolean') throw new ValidationError(`Invalid ${key}`);
  return value;
};

function parseFields(raw: unknown, rules: Record<string, Rule<unknown>>, label: string): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ValidationError(`Invalid ${label}`);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(rules, key)) throw new ValidationError(`Unknown field ${key}`);
    out[key] = rules[key]!(value, key);
  }
  return out;
}

const OWN_RULES = { title: required(120), description: text(2000), imageUrl: image };
const LINKED_RULES = { title: text(120), description: text(2000), imageUrl: image, hidden: flag };

export function parseNewProduct(raw: unknown): { title: string; price: number; compareAt?: number; description?: string; imageUrl?: string; sku?: string } {
  const fields = parseFields(raw, { ...OWN_RULES, price, compareAt, sku: text(64) }, 'product');
  if (fields.compareAt !== undefined && fields.price !== undefined && (fields.compareAt as number) <= (fields.price as number)) {
    throw new ValidationError('Invalid compareAt');
  }
  if (fields.title === undefined) throw new ValidationError('Invalid title');
  if (fields.price === undefined) throw new ValidationError('Invalid price');
  return fields as ReturnType<typeof parseNewProduct>;
}

/** Changes the row in place once the whole patch is valid. */
export function applyPatch(row: StoreProduct, platform: Product | undefined, patch: unknown): void {
  const rules = platform ? LINKED_RULES : { ...OWN_RULES, hidden: flag };
  const changes = parseFields(patch, rules, 'patch');
  if (!platform) {
    Object.assign(row, changes);
    return;
  }
  const defaults = { title: platform.name, description: platform.description, imageUrl: platform.imageUrl };
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'hidden') row.hidden = value as boolean;
    else if (value === '' || value === defaults[key as keyof typeof defaults]) delete row[key as keyof typeof defaults];
    else row[key as keyof typeof defaults] = value as string;
  }
}

/** Takes `price` out of a PATCH body, which `applyPatch` does not handle. The result has `price` only when the body had one. */
export function splitPricePatch(patch: unknown, currency: string): { rest: unknown; price?: PricePatch | null } {
  if (typeof patch !== 'object' || patch === null || Array.isArray(patch) || !('price' in patch)) return { rest: patch };
  const { price, ...rest } = patch as Record<string, unknown>;
  return { rest, price: parsePricePatch(price, currency) };
}

export function parseIds(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 100 || !raw.every((id) => typeof id === 'string' && id !== '')) {
    throw new ValidationError('Invalid productIds');
  }
  return [...new Set(raw as string[])];
}

const PHONE_RE = /^\+?[0-9 ()-]{7,20}$/;

export interface OrderInput {
  customer: { name: string; phone: string };
  lines: { productId: string; quantity: number }[];
}

export function parseOrderInput(raw: unknown): OrderInput {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ValidationError('Invalid order');
  const { name, phone, lines } = raw as Record<string, unknown>;
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 100) throw new ValidationError('Invalid name');
  if (typeof phone !== 'string' || !PHONE_RE.test(phone.trim())) throw new ValidationError('Invalid phone');
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 50) throw new ValidationError('Invalid lines');
  const seen = new Set<string>();
  const parsed = lines.map((line) => {
    const { productId, quantity } = (typeof line === 'object' && line !== null ? line : {}) as Record<string, unknown>;
    if (typeof productId !== 'string' || productId === '') throw new ValidationError('Invalid productId');
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new ValidationError('Invalid quantity');
    }
    if (seen.has(productId)) throw new ValidationError(`Duplicate product ${productId}`);
    seen.add(productId);
    return { productId, quantity };
  });
  return { customer: { name: name.trim(), phone: phone.trim() }, lines: parsed };
}
