import { fieldNameFromLabel } from '@msf/block-schema';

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
