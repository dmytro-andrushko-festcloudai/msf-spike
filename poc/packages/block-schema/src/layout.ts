import { z } from 'zod';

export const MAX_DEPTH = 12;
export const MAX_NODES = 600;
export const MAX_CUSTOM_CSS = 2000;

const SIZE = String.raw`(?:0|auto|\d{1,6}(?:\.\d{1,4})?(?:px|rem|em|%|vw|vh))`;

export const SizeValue = z
  .string()
  .regex(new RegExp(`^${SIZE}$`), { message: 'Розмір: 0, auto або число з px, rem, em, %, vw, vh' })
  .describe('Розмір: 0, auto або число з одиницею px, rem, em, %, vw чи vh');

export const SpacingValue = z
  .string()
  .regex(new RegExp(`^${SIZE}(?: ${SIZE}){0,3}$`), { message: 'Відступ: від 1 до 4 розмірів через один пробіл' })
  .describe('Відступ: від 1 до 4 розмірів через один пробіл');

const CHANNEL = String.raw`\d{1,3}(?:\.\d{1,4})?`;
const ALPHA = String.raw`(?:0|1|0?\.\d{1,4}|1\.0{1,4})`;
const COLOR = [
  '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})',
  `rgba?\\(${CHANNEL}, ?${CHANNEL}, ?${CHANNEL}(?:, ?${ALPHA})?\\)`,
  'var\\(--color-[a-z0-9][a-z0-9-]{0,39}\\)',
].join('|');

export const ColorValue = z
  .string()
  .regex(new RegExp(`^(?:${COLOR})$`), {
    message: 'Колір: #rgb, #rrggbb, #rrggbbaa, rgb()/rgba() з числами або var(--color-<name>)',
  })
  .describe('Колір: #rgb, #rrggbb, #rrggbbaa, rgb()/rgba() з числами або var(--color-<name>)');

export const NodeId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, { message: 'id: 1–64 символи з A-Z, a-z, 0-9, "_" і "-"' })
  .describe('Ідентифікатор вузла: 1–64 символи A-Z a-z 0-9 _ -, унікальний у межах сторінки');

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
