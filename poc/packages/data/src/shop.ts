import { Href } from '@msf/block-schema';
import { ValidationError } from './errors';
import type { AdminProduct, Product, Store, StoreProduct } from './types';

export type Catalogued = Pick<Store, 'id' | 'collectionId' | 'extraCollectionIds'>;

export const connectedCatalogs = (store: Catalogued): string[] =>
  store.collectionId === '' ? [] : [store.collectionId, ...(store.extraCollectionIds ?? [])];

const unlinkedFrom = (rows: StoreProduct[], platformProductId: string) =>
  rows.some((r) => r.originPlatformProductId === platformProductId);

/** `base`, or a variant of it no product of the site has or had. */
export function freeId(base: string, rows: StoreProduct[], retired: Record<string, string> = {}): string {
  let id = base;
  for (let n = 2; Object.hasOwn(retired, id) || rows.some((r) => r.id === id); n++) id = `${base}~${n}`;
  return id;
}

/**
 * The site's rows kept in step with its connected catalogs. A site without a shop keeps everything. The ids it adds
 * must come out the same on every call, because reads do not save.
 */
export function syncRows(store: Catalogued, rows: StoreProduct[], products: Product[], retired?: Record<string, string>): StoreProduct[] {
  const connected = connectedCatalogs(store).flatMap((c) => products.filter((p) => p.collectionId === c));
  if (store.collectionId === '') return rows;
  const held = new Set(connected.map((p) => p.id));
  const next = rows.filter((r) => !r.platformProductId || r.addedIndividually || held.has(r.platformProductId));
  const linked = new Set(next.flatMap((r) => [r.platformProductId, r.originPlatformProductId]));
  for (const p of connected) {
    if (!linked.has(p.id)) next.push({ id: freeId(p.id, next, retired), storeId: store.id, platformProductId: p.id, hidden: false });
  }
  return next;
}

export function adminProduct(store: Catalogued, rows: StoreProduct[], products: Product[], row: StoreProduct): AdminProduct {
  const platform = row.platformProductId ? products.find((p) => p.id === row.platformProductId) : undefined;
  const connected = connectedCatalogs(store);
  const { originPlatformProductId: origin } = row;
  const covered = platform !== undefined && connected.includes(platform.collectionId) && !unlinkedFrom(rows, platform.id);
  const original = origin === undefined ? undefined : products.find((p) => p.id === origin);
  const custom = platform
    ? {
        ...(row.title === undefined ? {} : { title: row.title }),
        ...(row.description === undefined ? {} : { description: row.description }),
        ...(row.imageUrl === undefined ? {} : { imageUrl: row.imageUrl }),
      }
    : {};
  return {
    id: row.id,
    sku: platform?.sku ?? row.sku ?? '',
    name: row.title ?? platform?.name ?? '',
    description: row.description ?? platform?.description ?? '',
    imageUrl: row.imageUrl ?? platform?.imageUrl ?? '',
    price: platform?.price ?? row.price ?? 0,
    visible: !row.hidden,
    source: row.platformProductId === undefined ? 'own' : covered ? 'catalog' : 'manual',
    catalogId: platform?.collectionId ?? '',
    ...(row.platformProductId === undefined ? {} : { platformProductId: row.platformProductId }),
    ...(origin === undefined ? {} : { originPlatformProductId: origin }),
    ...(platform ? { platform: { title: platform.name, description: platform.description, imageUrl: platform.imageUrl } } : {}),
    custom,
    removable: platform !== undefined && !covered,
    reappears:
      original !== undefined &&
      connected.includes(original.collectionId) &&
      !rows.some((r) => r !== row && (r.originPlatformProductId === origin || r.platformProductId === origin)),
  };
}

/** What the site sells, each SKU once: main catalog, extra catalogs, then the rest in the order they were added. */
export function listProducts(store: Catalogued, rows: StoreProduct[], products: Product[]): AdminProduct[] {
  const connected = connectedCatalogs(store);
  if (connected.length === 0) return [];
  const position = new Map(products.map((p, i) => [p.id, i]));
  const rank = (p: AdminProduct): [number, number] =>
    p.source === 'catalog' ? [connected.indexOf(p.catalogId), position.get(p.platformProductId!)!] : [connected.length, 0];
  const seen = new Set<string>();
  return rows
    .filter((r) => !r.platformProductId || position.has(r.platformProductId))
    .map((r) => adminProduct(store, rows, products, r))
    .sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1])
    .filter((p) => {
      const sku = p.sku.toLowerCase();
      if (seen.has(sku)) return false;
      seen.add(sku);
      return true;
    });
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

const price: Rule<number> = (value, key) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || Math.round(value * 100) / 100 !== value) {
    throw new ValidationError(`Invalid ${key}`);
  }
  return value;
};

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

const OWN_RULES = { title: required(120), description: text(2000), imageUrl: image, price };
const LINKED_RULES = { title: text(120), description: text(2000), imageUrl: image, hidden: flag };

export function parseNewProduct(raw: unknown): { title: string; price: number; description?: string; imageUrl?: string; sku?: string } {
  const fields = parseFields(raw, { ...OWN_RULES, sku: text(64) }, 'product');
  if (fields.title === undefined) throw new ValidationError('Invalid title');
  if (fields.price === undefined) throw new ValidationError('Invalid price');
  return fields as ReturnType<typeof parseNewProduct>;
}

/** Changes the row in place once the whole patch is valid. */
export function applyPatch(row: StoreProduct, platform: Product | undefined, patch: unknown): void {
  if (!platform) {
    const changes = parseFields(patch, { ...OWN_RULES, hidden: flag }, 'patch');
    Object.assign(row, changes);
    return;
  }
  if (typeof patch === 'object' && patch !== null && 'price' in patch) {
    throw new ValidationError('The price of a platform product comes from the platform');
  }
  const changes = parseFields(patch, LINKED_RULES, 'patch');
  const defaults = { title: platform.name, description: platform.description, imageUrl: platform.imageUrl };
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'hidden') row.hidden = value as boolean;
    else if (value === '' || value === defaults[key as keyof typeof defaults]) delete row[key as keyof typeof defaults];
    else row[key as keyof typeof defaults] = value as string;
  }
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
