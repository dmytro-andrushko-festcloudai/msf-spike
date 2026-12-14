import { ALL_BLOCK_TYPES, DEFAULT_THEME, PRODUCT_ELEMENT_TYPES, SECTION_TYPES, blockDefinitions, type BlockType, type PageNode, type SectionType, type SiteTheme } from '@msf/block-schema';
import { sectionTree } from '@msf/blocks';
import { NotFoundError, productSection } from '@msf/data';
import { getData } from './data';

// The example's own collection does not exist in the mock catalog; the seeded demo collection gives the grid products.
export const DEMO_COLLECTION = 'col-merch';

export function asBlockType(raw: string): BlockType | null {
  return (ALL_BLOCK_TYPES as readonly string[]).includes(raw) ? (raw as BlockType) : null;
}

export function exampleCount(type: BlockType): number {
  return blockDefinitions[type].examples.length;
}

// The catalog is tenant-independent, so only the theme of a store is read, never its pages or drafts.
export async function themeOfStore(storeId: string | undefined): Promise<SiteTheme> {
  if (!storeId || storeId.length > 100) return DEFAULT_THEME;
  const data = getData();
  try {
    return (await data.stores.get(await data.stores.ownerOf(storeId), storeId)).theme;
  } catch (e) {
    if (e instanceof NotFoundError) return DEFAULT_THEME;
    throw e;
  }
}

export function parseVariant(raw: string | undefined, type: BlockType): number | null {
  if (raw === undefined) return 0;
  if (!/^\d{1,4}$/.test(raw)) return null;
  const n = Number(raw);
  return n < exampleCount(type) ? n : null;
}

export const needsProduct = (type: BlockType): boolean => type === 'ProductSection' || (PRODUCT_ELEMENT_TYPES as readonly string[]).includes(type);

const sample = (id: string, n: number): PageNode =>
  ({ type: 'Text', props: { id: `${id}-sample-${n}`, text: `Sample ${n}`, padding: '12px', bgColor: '#eef2f7' } }) as unknown as PageNode;

/** What a block's preview shows: a section as the blocks it is made of, an empty container with samples inside. */
export function previewTree(type: BlockType, example: Record<string, unknown>, id: string): PageNode[] {
  if ((SECTION_TYPES as readonly string[]).includes(type)) return sectionTree(type as SectionType);
  if (type === 'ProductSection') return [productSection()];
  const children = Array.isArray(example.children) ? (example.children as PageNode[]) : [];
  const samples = type === 'Stack' ? 3 : type === 'Grid' ? 6 : 0;
  const shown = samples > 0 && children.length === 0 ? Array.from({ length: samples }, (_, i) => sample(id, i + 1)) : children;
  const props = { id, ...example, ...(samples > 0 ? { children: shown } : {}) };
  return [{ type, props } as unknown as PageNode];
}
