import { ValidationError } from '@msf/data';

const DEFAULT_URL = 'http://127.0.0.1:3210/v1/graphql';
const TIMEOUT_MS = 5_000;
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

export class OmsUnavailable extends Error {}

export interface OmsWorkgroup {
  id: string;
  name: string;
}

export interface OmsCollection {
  id: string;
  name: string;
  productCount: number;
}

export interface OmsProduct {
  id: string;
  sku: string;
  title: string;
  price: number;
}

export function omsUrl(raw = process.env.OMS_GRAPHQL_URL ?? DEFAULT_URL): URL {
  const url = new URL(raw);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) {
    throw new OmsUnavailable('OMS must be reached over https');
  }
  return url;
}

export function omsId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) throw new ValidationError(`Invalid ${field}`);
  return value;
}

async function query<T>(text: string, variables: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(omsUrl(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: text, variables }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'error',
    });
  } catch {
    throw new OmsUnavailable('The product service did not answer');
  }
  if (!res.ok) throw new OmsUnavailable('The product service did not answer');
  const body = (await res.json()) as { data?: T; errors?: unknown };
  if (body.errors || !body.data) throw new OmsUnavailable('The product service did not answer');
  return body.data;
}

const NOT_DELETED = '{ _or: [{ deleted: { _eq: false } }, { deleted: { _is_null: true } }] }';

export async function listWorkgroups(): Promise<OmsWorkgroup[]> {
  const data = await query<{ workgroups: { fcp_id: string; name: string | null }[] }>(
    `query { workgroups: oms_workgroup_v1_workgroups(where: ${NOT_DELETED}, order_by: { name: asc }) { fcp_id name } }`,
    {},
  );
  return data.workgroups.filter((w) => w.name).map((w) => ({ id: w.fcp_id, name: w.name as string }));
}

export async function listCollections(workgroupId: string): Promise<OmsCollection[]> {
  const data = await query<{
    collections: { fcp_id: string; name: string; items: { aggregate: { count: number } } }[];
  }>(
    `query ($workgroup: String!) {
      collections: oms_product_v1_product_catalogues(where: { workgroup_fcp_id: { _eq: $workgroup } }, order_by: { name: asc }) {
        fcp_id
        name
        items: productcatalogueitem_product_catalogue_fcp_id_array_aggregate { aggregate { count } }
      }
    }`,
    { workgroup: workgroupId },
  );
  return data.collections.map((c) => ({ id: c.fcp_id, name: c.name, productCount: c.items.aggregate.count }));
}

/** `null` when the collection does not belong to the workgroup, so a swapped id never reads another workgroup's products. */
export async function collectionProducts(workgroupId: string, collectionId: string): Promise<OmsProduct[] | null> {
  const data = await query<{
    collections: {
      items: {
        product: {
          nomenclatures: {
            fcp_id: string;
            name: string | null;
            sku: string | null;
            prices: { price_value_decimal: number | null; effective_date: string | null }[];
          }[];
        } | null;
      }[];
    }[];
  }>(
    `query ($workgroup: String!, $collection: String!) {
      collections: oms_product_v1_product_catalogues(where: { fcp_id: { _eq: $collection }, workgroup_fcp_id: { _eq: $workgroup } }) {
        items: productcatalogueitem_product_catalogue_fcp_id_array {
          product: product_catalogue_items_product_fcp_id_products {
            nomenclatures: nomenclature_product_fcp_id_array(order_by: { sku: asc }) {
              fcp_id
              name
              sku
              prices: price_nomenclature_fcp_id_array(order_by: { effective_date: desc }, limit: 1) { price_value_decimal effective_date }
            }
          }
        }
      }
    }`,
    { workgroup: workgroupId, collection: collectionId },
  );
  const [collection] = data.collections;
  if (!collection) return null;
  const products: OmsProduct[] = [];
  for (const item of collection.items) {
    for (const n of item.product?.nomenclatures ?? []) {
      const price = n.prices[0]?.price_value_decimal;
      if (n.name && n.sku && typeof price === 'number' && price > 0) products.push({ id: n.fcp_id, sku: n.sku, title: n.name, price });
    }
  }
  return products;
}
