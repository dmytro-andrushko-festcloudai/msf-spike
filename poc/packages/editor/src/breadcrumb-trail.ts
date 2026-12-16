export interface TrailNode {
  type: string;
  props: { id?: unknown; displayName?: unknown; children?: unknown };
}

export interface TrailStep {
  id: string;
  label: string;
}

const isNode = (value: unknown): value is TrailNode => typeof value === 'object' && value !== null && 'type' in value && 'props' in value;

/** The blocks from the top of the page down to the one with `id`, the block itself last; empty when the page has no such block. */
export function pathToBlock(content: readonly unknown[], id: string, labelOf: (type: string) => string): TrailStep[] {
  for (const node of content) {
    if (!isNode(node)) continue;
    const own = node.props.id;
    const step: TrailStep = {
      id: typeof own === 'string' ? own : '',
      label: typeof node.props.displayName === 'string' && node.props.displayName.trim() !== '' ? node.props.displayName : labelOf(node.type),
    };
    if (own === id) return [step];
    if (Array.isArray(node.props.children)) {
      const below = pathToBlock(node.props.children, id, labelOf);
      if (below.length > 0) return [step, ...below];
    }
  }
  return [];
}
