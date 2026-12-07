import { expect, it } from 'vitest';
import { BLOCK_TYPES, blocksJsonSchema } from './index';

it('blocksJsonSchema has an entry per BLOCK_TYPES with type "object"', () => {
  const schemas = blocksJsonSchema();
  for (const type of BLOCK_TYPES) {
    expect(schemas[type]).toMatchObject({ type: 'object' });
  }
});
