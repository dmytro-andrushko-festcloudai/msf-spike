import { styleOf } from '../style/style-of';

// The label is the layout node; what the author sees as the field (background, border, corners) is the control inside it.
const VISUAL_KEYS = ['bgColor', 'borderColor', 'borderRadius'];

type StyleType = Parameters<typeof styleOf>[0];

/** Splits the style of a form field: the layout goes to the label around it, the look to the control inside. */
export function fieldStyleOf(type: StyleType, id: string, props: Record<string, unknown>, editor: boolean | undefined) {
  const visual = Object.fromEntries(VISUAL_KEYS.filter((k) => k in props).map((k) => [k, props[k]]));
  const layoutProps = Object.fromEntries(Object.entries(props).filter(([k]) => !VISUAL_KEYS.includes(k)));
  const layout = styleOf(type, { id, ...layoutProps }, { editor });
  const field = styleOf(type, visual, { editor });
  const controlClass = field.className
    .split(' ')
    .filter((c) => c.startsWith('a-') || c.includes('bordered'))
    .join(' ');
  return { layout, controlClass, atoms: [...layout.atoms, ...field.atoms] };
}
