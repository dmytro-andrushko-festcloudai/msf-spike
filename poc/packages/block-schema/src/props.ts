import { z } from 'zod';
import { ColorValue, MAX_CUSTOM_CSS, SizeValue, SpacingValue } from './layout';
import { MediaUrl } from './media-url';

export const MAX_DISPLAY_NAME = 80;

const adaptiveFields = new WeakSet<z.ZodType>();

export function adaptive<T extends z.ZodType>(field: T): T {
  adaptiveFields.add(field);
  return field;
}

const Align = z.enum(['start', 'center', 'end', 'space-between', 'stretch']);
const SizeMode = z.enum(['fill', 'hug', 'fixed']);

export const sizeProps = {
  hidden: adaptive(z.boolean().optional()),
  widthMode: adaptive(SizeMode.optional()),
  heightMode: adaptive(SizeMode.optional()),
  width: adaptive(SizeValue.optional()),
  height: adaptive(SizeValue.optional()),
  minWidth: adaptive(SizeValue.optional()),
  maxWidth: adaptive(SizeValue.optional()),
  minHeight: adaptive(SizeValue.optional()),
  maxHeight: adaptive(SizeValue.optional()),
};

export const alignProps = {
  horizontalAlign: adaptive(Align.optional()),
  verticalAlign: adaptive(Align.optional()),
};

export const spacingProps = {
  padding: adaptive(SpacingValue.optional()),
  margin: adaptive(SpacingValue.optional()),
};

export const lookProps = {
  bgColor: ColorValue.optional(),
  borderColor: ColorValue.optional(),
  borderRadius: SizeValue.optional(),
};

export const backgroundProps = {
  backgroundImage: MediaUrl.optional(),
  overlay: ColorValue.optional(),
};

export const advancedProps = {
  customCss: z.string().max(MAX_CUSTOM_CSS).optional(),
};

const NAME_MESSAGE = `Name: up to ${MAX_DISPLAY_NAME} characters, no line breaks`;
// Built from a string: a literal line separator inside a regex literal breaks the parser.
const CONTROL_CHARS = new RegExp(String.raw`[\u0000-\u001f\u007f-\u009f  ]`);

export const displayNameField = z
  .string()
  .max(MAX_DISPLAY_NAME, { message: NAME_MESSAGE })
  .refine((value) => !CONTROL_CHARS.test(value), { message: NAME_MESSAGE });

export const identityProps = {
  displayName: displayNameField.optional(),
};

export const textStyleProps = {
  color: ColorValue.optional(),
  align: adaptive(z.enum(['start', 'center', 'end']).optional()),
};

export type PropSets = {
  size?: boolean;
  align?: boolean;
  spacing?: boolean;
  look?: boolean;
  background?: boolean;
  advanced?: boolean;
  identity?: boolean;
  textStyle?: boolean;
};

const SETS: Record<keyof PropSets, Record<string, z.ZodType>> = {
  size: sizeProps,
  align: alignProps,
  spacing: spacingProps,
  look: lookProps,
  background: backgroundProps,
  advanced: advancedProps,
  identity: identityProps,
  textStyle: textStyleProps,
};

type SetShape<U extends PropSets> = (U['size'] extends true ? typeof sizeProps : unknown) &
  (U['align'] extends true ? typeof alignProps : unknown) &
  (U['spacing'] extends true ? typeof spacingProps : unknown) &
  (U['look'] extends true ? typeof lookProps : unknown) &
  (U['background'] extends true ? typeof backgroundProps : unknown) &
  (U['advanced'] extends true ? typeof advancedProps : unknown) &
  (U['identity'] extends true ? typeof identityProps : unknown) &
  (U['textStyle'] extends true ? typeof textStyleProps : unknown);

// Overrides must not re-introduce field defaults, otherwise `mobile: {}` would reset values.
function withoutDefault(schema: z.ZodType): z.ZodType {
  let node = schema;
  while (node instanceof z.ZodOptional || node instanceof z.ZodDefault) node = node.unwrap() as z.ZodType;
  return node;
}

function adaptiveOf(shape: Record<string, z.ZodType>) {
  const picked: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(shape)) {
    if (adaptiveFields.has(field)) picked[key] = withoutDefault(field).optional();
  }
  const breakpoint = z.strictObject(picked).optional();
  return z.strictObject({ tablet: breakpoint, mobile: breakpoint });
}

export function blockSchema<S extends Record<string, z.ZodType>, const U extends PropSets>(own: S, use: U) {
  const shape: Record<string, z.ZodType> = { ...own };
  const add = (key: string, field: z.ZodType) => {
    if (key in shape) throw new Error(`Block schema: the prop "${key}" is defined twice`);
    shape[key] = field;
  };
  for (const [name, enabled] of Object.entries(use) as [keyof PropSets, boolean | undefined][]) {
    if (!enabled) continue;
    for (const [key, field] of Object.entries(SETS[name])) add(key, field);
  }
  add('adaptive', adaptiveOf(shape).optional());
  return z.strictObject(shape) as unknown as z.ZodObject<
    S & SetShape<U> & { adaptive: z.ZodOptional<ReturnType<typeof adaptiveOf>> }
  >;
}

export function adaptiveKeysOf(schema: z.ZodObject): string[] {
  return Object.entries(schema.shape)
    .filter(([, field]) => adaptiveFields.has(field as z.ZodType))
    .map(([key]) => key);
}
