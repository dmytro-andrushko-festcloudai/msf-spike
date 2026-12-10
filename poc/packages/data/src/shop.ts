import { Href } from '@msf/block-schema';
import { ValidationError } from './errors';
import type { AdminProduct, Product, ProductContent, ProductOverride, ShopProduct } from './types';

export const contentKey = (tenantId: string, productId: string) => `${tenantId}\u0000${productId}`;
export const overrideKey = (storeId: string, productId: string) => `${storeId}\u0000${productId}`;

type Changes = Record<string, string | boolean>;
type Rule = (key: string, value: unknown) => string | boolean;

const text =
  (max: number): Rule =>
  (key, value) => {
    if (typeof value !== 'string' || value.trim().length > max) throw new ValidationError(`Invalid ${key}`);
    return value.trim();
  };

const image: Rule = (key, value) => {
  if (value === '') return '';
  if (typeof value !== 'string' || !Href.safeParse(value).success) throw new ValidationError(`Invalid ${key}`);
  return value;
};

const flag: Rule = (key, value) => {
  if (typeof value !== 'boolean') throw new ValidationError(`Invalid ${key}`);
  return value;
};

const SHARED: Record<string, Rule> = { title: text(120), description: text(2000), imageUrl: image };
const OVERRIDE: Record<string, Rule> = { title: text(120), description: text(2000), hidden: flag };

function parseChanges(raw: unknown, rules: Record<string, Rule>, label: string): Changes {
  if (raw === undefined) return {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ValidationError(`Invalid ${label}`);
  const out: Changes = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(rules, key)) throw new ValidationError(`Unknown ${label} field ${key}`);
    out[key] = rules[key]!(key, value);
  }
  return out;
}

export function parseProductPatch(raw: unknown): { shared: Changes; override: Changes } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ValidationError('Invalid patch');
  const { shared, override, ...rest } = raw as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) throw new ValidationError(`Unknown field ${unknown}`);
  return { shared: parseChanges(shared, SHARED, 'shared'), override: parseChanges(override, OVERRIDE, 'override') };
}

/** An empty string removes the field, so the value falls back to the next level. */
export function mergeFields<T extends object>(current: T | undefined, changes: Changes): T {
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(changes)) {
    if (value === '') delete next[key];
    else next[key] = value;
  }
  return next as T;
}

export function resolveProduct(p: Product, shared: ProductContent = {}, override: ProductOverride = {}): ShopProduct {
  return {
    id: p.id,
    sku: p.sku,
    name: override.title ?? shared.title ?? p.name,
    description: override.description ?? shared.description ?? p.description,
    imageUrl: shared.imageUrl ?? p.imageUrl,
    price: p.price,
    visible: override.hidden !== true,
  };
}

export function adminProduct(p: Product, shared: ProductContent = {}, override: ProductOverride = {}): AdminProduct {
  return { ...resolveProduct(p, shared, override), shared: { ...shared }, override: { ...override } };
}
