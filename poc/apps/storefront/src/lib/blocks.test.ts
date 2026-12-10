import { describe, expect, it } from 'vitest';
import { ALL_BLOCK_TYPES } from '@msf/block-schema';
import { asBlockType, parseVariant } from './blocks';

describe('asBlockType', () => {
  it.each(ALL_BLOCK_TYPES)('resolves %s', (type) => {
    expect(asBlockType(type)).toBe(type);
  });

  it.each(['nope', '__proto__', 'constructor', 'toString', ''])('rejects %j', (raw) => {
    expect(asBlockType(raw)).toBeNull();
  });

  it('knows the variants of a primitive', () => {
    expect(parseVariant(undefined, 'Stack')).toBe(0);
    expect(parseVariant('999', 'Stack')).toBeNull();
  });
});
