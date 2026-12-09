import type { PageNode } from '@poc/block-schema';

// Ids here are placeholders: `sectionTree` replaces all of them before a tree leaves this package.
let counter = 0;

export function node(type: PageNode['type'], props: Record<string, unknown>, children?: PageNode[]): PageNode {
  const id = `n${++counter}`;
  return { type, props: { ...props, id, ...(children ? { children } : {}) } } as PageNode;
}

export const section = (type: PageNode['type'], props: Record<string, unknown>, children: PageNode[]) =>
  node(type, { as: 'section', direction: 'column', ...props }, children);
