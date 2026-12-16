import { describe, expect, it } from 'vitest';
import { pathToBlock } from './breadcrumb-trail';

const node = (type: string, props: Record<string, unknown>) => ({ type, props });
const names: Record<string, string> = { Stack: 'Container', Text: 'Text' };
const label = (type: string) => names[type] ?? type;

const page = [
  node('Stack', { id: 'outer', displayName: 'Hero', children: [node('Stack', { id: 'inner', children: [node('Text', { id: 'hello' })] })] }),
  node('Text', { id: 'lonely' }),
];

describe('pathToBlock', () => {
  it('lists the parents from the top, then the block, naming them as the owner did', () => {
    expect(pathToBlock(page, 'hello', label)).toEqual([
      { id: 'outer', label: 'Hero' },
      { id: 'inner', label: 'Container' },
      { id: 'hello', label: 'Text' },
    ]);
  });

  it('gives a top-level block alone', () => {
    expect(pathToBlock(page, 'lonely', label)).toEqual([{ id: 'lonely', label: 'Text' }]);
  });

  it('is empty for a block the page does not have', () => {
    expect(pathToBlock(page, 'missing', label)).toEqual([]);
  });

  it('falls back to the kind of block for a blank name and ignores what is not a block', () => {
    expect(pathToBlock([node('Stack', { id: 'a', displayName: '  ', children: [null, 3, node('Text', { id: 'b' })] })], 'b', label)).toEqual([
      { id: 'a', label: 'Container' },
      { id: 'b', label: 'Text' },
    ]);
  });
});
