import { fieldNameFromLabel, walkNodes, type PageNode } from '@msf/block-schema';

/** The names the field blocks start with; a field that still has one has not been named yet. */
const STARTING_NAMES: ReadonlySet<string> = new Set(['field', 'choice', 'agree']);

interface FieldProps {
  id: string;
  name?: unknown;
  label?: unknown;
}

/**
 * The props of a form field with a name made from its label, or nothing when the name should stay.
 * The owner never types a name; once one is made it is kept, so renaming a label does not move the messages already received.
 */
export function nameForField<P extends FieldProps>(props: P, siblings: { props: { id: unknown; name?: unknown } }[]): P | undefined {
  const label = typeof props.label === 'string' ? props.label.trim() : '';
  const name = typeof props.name === 'string' ? props.name : '';
  if (label === '' || !(name === '' || STARTING_NAMES.has(name))) return undefined;
  const taken = siblings.filter((s) => s.props.id !== props.id && typeof s.props.name === 'string').map((s) => s.props.name as string);
  return { ...props, name: fieldNameFromLabel(label, taken) };
}

export const FIELD_TYPES: ReadonlySet<string> = new Set(['Input', 'Select', 'Checkbox', 'Switcher']);

/** The fields a field's name must differ from: those of its form, or of the block it sits in when it is outside a form. */
export function fieldsNear(page: PageNode[], id: string): { props: { id: unknown; name?: unknown } }[] {
  const trail: PageNode[] = [];
  let scope: PageNode | undefined;
  walkNodes(page, (node, info) => {
    trail.length = info.depth - 1;
    if (node.props.id === id) scope = [...trail].reverse().find((a) => a.type === 'Form') ?? trail[trail.length - 1];
    trail.push(node);
  });
  if (!scope) return [];
  const out: PageNode[] = [];
  walkNodes(scope.props.children as PageNode[], (node) => {
    if (FIELD_TYPES.has(node.type)) out.push(node);
  });
  return out;
}
