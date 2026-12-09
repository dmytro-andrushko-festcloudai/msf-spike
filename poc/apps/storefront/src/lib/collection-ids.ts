import { walkNodes, type PageNode } from '@poc/block-schema';

// Puck's `Data` and PageData differ in type only; walkNodes reads `type` and `props.children`, which both carry.
export function collectionIds(data: { content?: unknown }): string[] {
  const ids = new Set<string>();
  walkNodes((Array.isArray(data.content) ? data.content : []) as PageNode[], (node) => {
    if (node.type !== 'ProductGrid') return;
    const id = String((node.props as { collectionId?: unknown }).collectionId ?? '');
    if (id) ids.add(id);
  });
  return [...ids];
}
