import { ALL_BLOCK_TYPES, blockDefinitions, type BlockType } from '@msf/block-schema';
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
export async function themeOfStore(storeId: string | undefined): Promise<Record<string, string>> {
  if (!storeId || storeId.length > 100) return {};
  const data = getData();
  try {
    const theme = (await data.stores.get(await data.stores.ownerOf(storeId), storeId)).theme;
    return typeof theme === 'object' && theme !== null ? theme : {};
  } catch (e) {
    if (e instanceof NotFoundError) return {};
    throw e;
  }
}

export function parseVariant(raw: string | undefined, type: BlockType): number | null {
  if (raw === undefined) return 0;
  if (!/^\d{1,4}$/.test(raw)) return null;
  const n = Number(raw);
  return n < exampleCount(type) ? n : null;
}
