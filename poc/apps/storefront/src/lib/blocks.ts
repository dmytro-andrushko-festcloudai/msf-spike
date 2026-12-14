import { ALL_BLOCK_TYPES, DEFAULT_THEME, blockDefinitions, type BlockType, type SiteTheme } from '@msf/block-schema';
import { NotFoundError } from '@msf/data';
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
