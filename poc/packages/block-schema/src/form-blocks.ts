import { z } from 'zod';
import type { BlockDefinition } from './blocks';
import { BASE } from './base-blocks';
import { AnchorHref, Href } from './href';
import { blockSchema } from './props';

/** The form fields that come after Input. Input itself is a primitive in `primitives.ts`. */
export const FORM_TYPES = ['Select', 'Checkbox'] as const;
export type FormType = (typeof FORM_TYPES)[number];

export const FieldName = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, {
  message: 'name: a letter, then letters, digits, "_" or "-", up to 64 characters',
});

export const OPTION_MAX_LENGTH = 80;
const OPTION_MESSAGE = `Each option: 1 to ${OPTION_MAX_LENGTH} characters on one line`;
// Built from a string: a literal line separator inside a regex literal breaks the parser.
const CONTROL_CHARS = new RegExp(String.raw`[\u0000-\u001f\u007f-\u009f  ]`);

const Option = z
  .string()
  .max(OPTION_MAX_LENGTH, { message: OPTION_MESSAGE })
  .refine((text) => text.trim() !== '' && !CONTROL_CHARS.test(text), { message: OPTION_MESSAGE });

/** A list of choices shown by their text, which is also what the form sends. */
export function optionList(max: number) {
  return z
    .array(Option)
    .min(2, { message: 'Add at least two options' })
    .max(max, { message: `Add at most ${max} options` })
    .refine((list) => new Set(list.map((text) => text.trim())).size === list.length, { message: 'Each option must be different' });
}

export const SELECT_MAX_OPTIONS = 100;

const SelectSchema = blockSchema(
  {
    name: FieldName,
    label: z.string().max(120).optional(),
    options: optionList(SELECT_MAX_OPTIONS),
    placeholder: z.string().max(80).optional(),
    required: z.boolean().default(false),
  },
  BASE,
);

const CheckboxSchema = blockSchema(
  {
    name: FieldName,
    label: z.string().min(1, { message: 'Write what the visitor agrees to' }).max(200),
    linkLabel: z.string().max(80).optional(),
    href: Href.or(AnchorHref).optional(),
    newTab: z.boolean().optional(),
    required: z.boolean().default(false),
    defaultChecked: z.boolean().default(false),
  },
  BASE,
);

type Def = Omit<BlockDefinition, 'type'> & { type: FormType };
const def = (d: Def) => d as unknown as BlockDefinition;

export const formDefinitions: Record<FormType, BlockDefinition> = {
  Select: def({
    type: 'Select',
    label: 'Select',
    category: 'forms',
    description:
      'A drop-down list with a label: the visitor picks one of the options, and the picked text is what the form sends. Add from 2 to 100 different options; placeholder is the hint shown before a choice. The name field is the field name in Latin letters.',
    schema: SelectSchema,
    defaults: { name: 'choice', label: 'Choose one', options: ['Option 1', 'Option 2', 'Option 3'], required: false },
    examples: [{ name: 'size', label: 'Size', options: ['Small', 'Medium', 'Large'], placeholder: 'Choose a size', required: true }],
  }),
  Checkbox: def({
    type: 'Checkbox',
    label: 'Checkbox',
    category: 'forms',
    description:
      'A tick box with a text, for consent or a yes/no choice. Optionally a link after the text (linkLabel is its text, href its address, newTab opens it in a new tab), for example "Terms and conditions". Set required to make ticking it mandatory. The name field is the field name in Latin letters.',
    schema: CheckboxSchema,
    defaults: { name: 'agree', label: 'I agree', required: false, defaultChecked: false },
    examples: [{ name: 'terms', label: 'I accept the', linkLabel: 'terms and conditions', href: '/terms', newTab: true, required: true }],
  }),
};
