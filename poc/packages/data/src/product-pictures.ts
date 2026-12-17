/**
 * Pictures of the repository for demo products. The addresses are fixed paths under `/stock/`, so a product never points at
 * another site or at a file a tenant could swap.
 */
const SLUGS = ['coffee-bag', 'tube', 'advent', 'tea-tin', 'jar', 'bottle', 'box', 'mug'] as const;

export type ProductPictureSlug = (typeof SLUGS)[number];

export const PRODUCT_PICTURES: readonly string[] = SLUGS.map((slug) => `/stock/product-${slug}.svg`);

export const productPicture = (slug: ProductPictureSlug): string => `/stock/product-${slug}.svg`;

/** The same picture for the same id on every call (FNV-1a), so the page does not change between reloads. */
export function productPictureFor(id: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  return PRODUCT_PICTURES[(hash >>> 0) % PRODUCT_PICTURES.length]!;
}
