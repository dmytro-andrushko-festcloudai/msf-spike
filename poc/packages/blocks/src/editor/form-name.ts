import type { PageNode } from '@msf/block-schema';

type Props = Record<string, unknown>;

const findForm = (children: unknown): PageNode | undefined => {
  if (!Array.isArray(children)) return undefined;
  for (const child of children as PageNode[]) {
    if (child.type === 'Form') return child;
    const inner = findForm(child.props.children);
    if (inner) return inner;
  }
  return undefined;
};

/** A ready section that wraps a form shows the form's name as its own field; this is where it is read from. */
export function formNameOf(props: Props): string | undefined {
  const name = findForm(props.children)?.props.displayName;
  return typeof name === 'string' ? name : undefined;
}

/** The section with the first form's name replaced; the stored value stays the form's `displayName`. */
export function withFormName(props: Props, name: string): Props {
  let done = false;
  const visit = (children: unknown): unknown =>
    Array.isArray(children)
      ? (children as PageNode[]).map((child) => {
          if (done) return child;
          if (child.type === 'Form') {
            done = true;
            return { ...child, props: { ...child.props, displayName: name } } as PageNode;
          }
          const inner = visit(child.props.children);
          return inner === child.props.children ? child : ({ ...child, props: { ...child.props, children: inner } } as PageNode);
        })
      : children;
  return { ...props, children: visit(props.children) };
}
