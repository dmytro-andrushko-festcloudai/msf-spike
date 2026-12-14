import { z } from 'zod';
import { SHADE_STEPS } from './shades';
import { GROUP_NAME_PATTERN } from './theme-rules';

export const MAX_DEPTH = 12;
export const MAX_NODES = 600;
export const MAX_CUSTOM_CSS = 2000;

// The fixed tokens of tokens.css; a block can point at them instead of a number.
const SPACE_RADIUS_TOKEN = String.raw`var\(--(?:space-[1-6]|radius-(?:sm|md|lg|full))\)`;
const SIZE = String.raw`(?:0|auto|\d{1,6}(?:\.\d{1,4})?(?:px|rem|em|%|vw|vh)|${SPACE_RADIUS_TOKEN})`;

export const SizeValue = z
  .string()
  .regex(new RegExp(`^${SIZE}$`), { message: 'Size: 0, auto or a number with px, rem, em, %, vw, vh' })
  .describe('Size: 0, auto, a number with the unit px, rem, em, %, vw or vh, or a theme token var(--space-1) to var(--space-6), var(--radius-sm|md|lg|full)')
  .meta({ id: 'SizeValue' });

export const SpacingValue = z
  .string()
  .regex(new RegExp(`^${SIZE}(?: ${SIZE}){0,3}$`), { message: 'Spacing: 1 to 4 sizes separated by single spaces' })
  .describe('Spacing: 1 to 4 sizes separated by single spaces')
  .meta({ id: 'SpacingValue' });

const CHANNEL = String.raw`\d{1,3}(?:\.\d{1,4})?`;
const ALPHA = String.raw`(?:0|1|0?\.\d{1,4}|1\.0{1,4})`;
const COLOR = [
  '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})',
  `rgba?\\(${CHANNEL}, ?${CHANNEL}, ?${CHANNEL}(?:, ?${ALPHA})?\\)`,
  `var\\(--color-(?:bg|surface|text|muted|on-${GROUP_NAME_PATTERN}|${GROUP_NAME_PATTERN}-(?:${SHADE_STEPS.join('|')}))\\)`,
].join('|');

export const ColorValue = z
  .string()
  .regex(new RegExp(`^(?:${COLOR})$`), {
    message: 'Colour: use a theme colour, #rrggbb or rgb(...)',
  })
  .describe(
    'Colour: #rgb, #rrggbb, #rrggbbaa, rgb()/rgba() with numbers, or a theme colour: var(--color-<group>-<step>) (group primary, secondary, accent or a custom one; step light-soft, light-hover, light-focus, light-default, light-muted, soft, hover, default, focus, muted, extra), var(--color-on-<group>), var(--color-bg), var(--color-surface), var(--color-text), var(--color-muted)',
  )
  .meta({ id: 'ColorValue' });

export const NodeId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, { message: 'id: 1–64 characters from A-Z, a-z, 0-9, "_" and "-"' })
  .describe('Node identifier: 1–64 characters A-Z a-z 0-9 _ -, unique within the page');

const Align = z.enum(['start', 'center', 'end', 'space-between', 'stretch']);
const SizeMode = z.enum(['fill', 'hug', 'fixed']);

export const layoutFields = {
  widthMode: SizeMode.optional(),
  heightMode: SizeMode.optional(),
  width: SizeValue.optional(),
  height: SizeValue.optional(),
  minWidth: SizeValue.optional(),
  maxWidth: SizeValue.optional(),
  minHeight: SizeValue.optional(),
  maxHeight: SizeValue.optional(),
  padding: SpacingValue.optional(),
  margin: SpacingValue.optional(),
  horizontalAlign: Align.optional(),
  verticalAlign: Align.optional(),
  hidden: z.boolean().optional(),
  customCss: z.string().max(MAX_CUSTOM_CSS).optional(),
};

export const visualFields = {
  bgColor: ColorValue.optional(),
  borderColor: ColorValue.optional(),
  borderRadius: SizeValue.optional(),
};

export const ADAPTIVE_LAYOUT_KEYS = (Object.keys(layoutFields) as (keyof typeof layoutFields)[]).filter(
  (k) => k !== 'customCss',
);

// Overrides must not re-introduce field defaults, otherwise `mobile: {}` would reset values.
function withoutDefault(schema: z.ZodType): z.ZodType {
  let node = schema;
  while (node instanceof z.ZodOptional || node instanceof z.ZodDefault) node = node.unwrap() as z.ZodType;
  return node;
}

export function adaptiveOf(shape: Record<string, z.ZodType>, ownKeys: readonly string[] = []): z.ZodType {
  const keys = new Set<string>([...ADAPTIVE_LAYOUT_KEYS, ...ownKeys]);
  const picked: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(shape)) {
    if (keys.has(key)) picked[key] = withoutDefault(field).optional();
  }
  const breakpoint = z.strictObject(picked).optional();
  return z.strictObject({ tablet: breakpoint, mobile: breakpoint });
}
