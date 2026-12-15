import { z } from 'zod';
import { ALL_BLOCK_TYPES, blockDefinitions, type BlockType } from './blocks';
import { createPageSchema, type RootLimits } from './validate';

export function blocksJsonSchema(): Record<BlockType, object> {
  const out = {} as Record<BlockType, object>;
  for (const type of ALL_BLOCK_TYPES) {
    out[type] = z.toJSONSchema(blockDefinitions[type].schema);
  }
  return out;
}

/** One `z.toJSONSchema` call over the whole page, so `$ref`s are relative to the document root (spike ruling D); a prop shared by many blocks is described once. */
export function pageJsonSchema(limits: RootLimits = {}): Record<string, unknown> {
  const { $schema: _omit, ...schema } = z.toJSONSchema(createPageSchema(limits), { reused: 'ref' }) as Record<string, unknown>;
  return schema;
}
