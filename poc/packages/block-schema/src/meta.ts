import { ALL_BLOCK_TYPES, blockDefinitions, type BlockType } from './blocks';

export interface BlockMeta {
  type: BlockType;
  label: string;
  category: string;
  description: string;
  examples: unknown[];
}

export function listBlockMeta(): BlockMeta[] {
  return ALL_BLOCK_TYPES.map((type) => {
    const { label, category, description, examples } = blockDefinitions[type];
    return { type, label, category, description, examples };
  });
}
