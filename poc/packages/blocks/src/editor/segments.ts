import type { SegmentedOption } from '@msf/editor-ui';

// Short, plain choices read best side by side; a longer list or longer words stay in a list.
const SEGMENTED_KEYS: ReadonlySet<string> = new Set(['direction', 'orientation', 'align', 'size', 'variant']);
const MAX_SEGMENTS = 4;
const MAX_LABEL = 18;
const NOT_SET = 'Default';

/**
 * The segments for a field of a few short text choices, or undefined when the field belongs in a list.
 * A field that may be left unset gets a first segment for that, so the choice can always be taken back.
 */
export function segmentsFor(key: string, options: readonly { label: string; value: unknown }[], blank: boolean): SegmentedOption[] | undefined {
  if (!SEGMENTED_KEYS.has(key)) return undefined;
  const choices: SegmentedOption[] = [];
  for (const option of options) {
    if (typeof option.value !== 'string' || option.value === '') return undefined;
    choices.push({ value: option.value, label: option.label });
  }
  const all = blank ? [{ value: '', label: NOT_SET }, ...choices] : choices;
  if (all.length < 2 || all.length > MAX_SEGMENTS) return undefined;
  return all.some((option) => option.label.length > MAX_LABEL) ? undefined : all;
}
