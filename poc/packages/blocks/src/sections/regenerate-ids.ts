import type { PageNode } from '@msf/block-schema';

const randomId = () => `n${crypto.randomUUID().replace(/-/g, '')}`;

/** Copies the tree with every id replaced, nested ones included; a new id never equals one in `taken` or one already issued. */
export function regenerateIds(nodes: PageNode[], makeId: () => string = randomId, taken: Iterable<string> = []): PageNode[] {
  const used = new Set(taken);
  const fresh = () => {
    let id = makeId();
    while (used.has(id)) id = makeId();
    used.add(id);
    return id;
  };
  const visit = (n: PageNode): PageNode => {
    const { children, ...rest } = n.props as { children?: unknown } & Record<string, unknown>;
    const props = { ...rest, id: fresh(), ...(Array.isArray(children) ? { children: (children as PageNode[]).map(visit) } : {}) };
    return { ...n, props } as PageNode;
  };
  return nodes.map(visit);
}

/** The same tree without any `props.id`, for Puck defaultProps: Puck assigns ids to slot items that lack one. */
export function stripIds(nodes: PageNode[]): unknown[] {
  return nodes.map((n) => {
    const { id: _id, children, ...rest } = n.props as { id: string; children?: unknown } & Record<string, unknown>;
    return { type: n.type, props: { ...rest, ...(Array.isArray(children) ? { children: stripIds(children as PageNode[]) } : {}) } };
  });
}
