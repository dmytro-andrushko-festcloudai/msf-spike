import { z } from 'zod';
import { ALL_BLOCK_TYPES, blockDefinitions, type BlockType } from './blocks';

export function blocksJsonSchema(): Record<BlockType, object> {
  const out = {} as Record<BlockType, object>;
  for (const type of ALL_BLOCK_TYPES) {
    out[type] = z.toJSONSchema(blockDefinitions[type].schema);
  }
  return out;
}
