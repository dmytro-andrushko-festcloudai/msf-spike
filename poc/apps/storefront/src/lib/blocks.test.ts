import { describe, expect, it } from 'vitest';
import { ALL_BLOCK_TYPES, PRODUCT_ELEMENT_TYPES, SECTION_TYPES, walkNodes, type PageNode } from '@msf/block-schema';
import { asBlockType, needsProduct, parseVariant, previewTree } from './blocks';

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

describe('previewTree', () => {
  const idsOf = (nodes: PageNode[]) => {
    const ids: string[] = [];
    walkNodes(nodes, (node) => ids.push(node.props.id));
    return ids;
  };

  it('shows a section as the blocks it is made of, not as its empty container', () => {
    for (const type of SECTION_TYPES) {
      const tree = previewTree(type, {}, `${type}-0`);
      expect(idsOf(tree).length, type).toBeGreaterThan(1);
    }
  });

  it('puts samples inside an empty Stack and Grid, so the container can be seen', () => {
    const stack = previewTree('Stack', { direction: 'row', children: [] }, 'Stack-0');
    const grid = previewTree('Grid', { columns: 4, children: [] }, 'Grid-0');
    expect(idsOf(stack).length).toBeGreaterThanOrEqual(3);
    expect(idsOf(grid).length).toBeGreaterThanOrEqual(5);
  });

  it('shows the product section with the blocks of a product page inside it', () => {
    expect(idsOf(previewTree('ProductSection', {}, 'ProductSection-0')).length).toBeGreaterThan(3);
  });

  it('keeps the children a container example already has', () => {
    const child = { type: 'Text', props: { id: 'mine', text: 'Mine' } };
    expect(idsOf(previewTree('Stack', { children: [child] }, 'Stack-0'))).toEqual(['Stack-0', 'mine']);
  });

  it('gives every block its own id, and a plain block is just itself', () => {
    const ids = idsOf(previewTree('Grid', { children: [] }, 'Grid-0'));
    expect(new Set(ids).size).toBe(ids.length);
    expect(previewTree('Badge', { text: 'New' }, 'Badge-0')).toEqual([{ type: 'Badge', props: { id: 'Badge-0', text: 'New' } }]);
  });
});

describe('needsProduct', () => {
  it('is true for the blocks of a product page and for nothing else', () => {
    for (const type of [...PRODUCT_ELEMENT_TYPES, 'ProductSection'] as const) expect(needsProduct(type), type).toBe(true);
    for (const type of ['Banner', 'Stack', 'Image', 'ShopContent'] as const) expect(needsProduct(type), type).toBe(false);
  });
});
