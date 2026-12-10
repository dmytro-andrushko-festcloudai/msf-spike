import { describe, expect, it } from 'vitest';
import { collectionIds } from './collection-ids';

const grid = (id: string, collectionId: unknown) => ({ type: 'ProductGrid', props: { id, collectionId, limit: 6, columns: 3 } });
const stack = (id: string, children: unknown[]) => ({ type: 'Stack', props: { id, children } });

describe('collectionIds', () => {
  it('finds a flat ProductGrid, as before', () => {
    expect(collectionIds({ content: [grid('g', 'featured')] } as never)).toEqual(['featured']);
  });

  it('finds a ProductGrid three levels deep and de-duplicates across levels', () => {
    const data = {
      content: [
        grid('top', 'featured'),
        stack('s1', [stack('s2', [stack('s3', [grid('deep', 'sale'), grid('deep2', 'featured')])]), grid('mid', 'new')]),
      ],
    };
    expect(collectionIds(data as never).sort()).toEqual(['featured', 'new', 'sale']);
  });

  it('ignores empty or non-string ids, other blocks, and a missing content', () => {
    expect(collectionIds({} as never)).toEqual([]);
    expect(collectionIds({ content: [stack('s', [grid('g', ''), { type: 'Text', props: { id: 't', text: 'x', collectionId: 'nope' } }])] } as never)).toEqual([]);
  });

  it('does not recurse into children of blocks other than Stack', () => {
    const data = { content: [{ type: 'Text', props: { id: 't', children: [grid('g', 'hidden')] } }] };
    expect(collectionIds(data as never)).toEqual([]);
  });
});
