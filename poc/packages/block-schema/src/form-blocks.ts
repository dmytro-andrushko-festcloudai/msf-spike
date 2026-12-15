import { z } from 'zod';
import type { BlockDefinition } from './blocks';
import { BASE } from './base-blocks';
import { AnchorHref, Href } from './href';
import { SizeValue } from './layout';
import { adaptive, blockSchema, displayNameField } from './props';

/** The form fields that come after Input. Input itself is a primitive in `primitives.ts`. */
export const FORM_TYPES = ['Form', 'Select', 'Checkbox', 'Switcher'] as const;
export type FormType = (typeof FORM_TYPES)[number];

export const FieldName = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, {
  message: 'name: a letter, then letters, digits, "_" or "-", up to 64 characters',
});

/** A name for a field made of its label: Latin letters, digits and "_", different from `taken`. */
export function fieldNameFromLabel(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = label
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
  const root = base === '' ? 'field' : /^[a-z]/.test(base) ? base : `field_${base}`;
  let name = root;
  for (let n = 2; used.has(name); n++) name = `${root}_${n}`;
  return name;
}

export const FORM_MAX_FIELDS = 20;
export const PAGE_MAX_FORMS = 5;
export const FORM_MESSAGE_MAX_LENGTH = 200;

/** A page of this site: `/` or `/slug`. No host, query, fragment or second segment, so a form cannot lead the visitor away. */
export const PagePath = z
  .string()
  .max(61)
  .regex(/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/, { message: 'Choose a page of this site' });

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

export const SWITCHER_MAX_OPTIONS = 8;

const SwitcherSchema = blockSchema(
  {
    name: FieldName,
    label: z.string().max(120).optional(),
    options: optionList(SWITCHER_MAX_OPTIONS),
    defaultValue: z.string().max(OPTION_MAX_LENGTH).optional(),
    appearance: z.enum(['buttons', 'radio']).default('buttons'),
    direction: adaptive(z.enum(['row', 'column']).default('row')),
    required: z.boolean().default(false),
  },
  BASE,
);

const FORM_NAME_MESSAGE = 'Give the form a name so you can tell its messages apart';

const FormSchema = blockSchema(
  {
    displayName: displayNameField.refine((v) => v.trim() !== '', { message: FORM_NAME_MESSAGE }),
    successMessage: z.string().max(FORM_MESSAGE_MAX_LENGTH).default('Thank you! We will contact you soon.'),
    errorMessage: z.string().max(FORM_MESSAGE_MAX_LENGTH).default('Something went wrong. Please try again.'),
    redirectTo: PagePath.optional(),
    direction: adaptive(z.enum(['row', 'column']).default('column')),
    gap: adaptive(SizeValue.optional()),
    children: z.array(z.unknown()),
  },
  { size: true, spacing: true, look: true, advanced: true, align: true, background: true },
);

type Def = Omit<BlockDefinition, 'type'> & { type: FormType };
const def = (d: Def) => d as unknown as BlockDefinition;

export const formDefinitions: Record<FormType, BlockDefinition> = {
  Form: def({
    type: 'Form',
    label: 'Form',
    category: 'forms',
    description:
      'A form a visitor fills in and sends; the messages are kept for the site owner. Put the fields (Input, Select, Checkbox, Switcher) and exactly one Button with the action submit in children. displayName names the form in the list of messages. successMessage and errorMessage are shown after sending; redirectTo, if set, is a page of this site (such as /thank-you) to go to instead. direction and gap lay the children out like a Stack. No password or file fields; at most 20 fields; a form cannot be inside another form.',
    schema: FormSchema,
    defaults: { displayName: 'Contact form', direction: 'column', gap: '16px', children: [] },
    examples: [{ displayName: 'Contact form', successMessage: 'Thank you! We will contact you soon.', redirectTo: '/thank-you', direction: 'column', gap: '16px', children: [] }],
  }),
  Select: def({
    type: 'Select',
    label: 'Select',
    category: 'forms',
    description:
      'A drop-down list: the visitor picks one of 2 to 100 different options. placeholder is the hint shown before a choice. name is the field name, in Latin letters.',
    schema: SelectSchema,
    defaults: { name: 'choice', label: 'Choose one', options: ['Option 1', 'Option 2', 'Option 3'], required: false },
    examples: [{ name: 'size', label: 'Size', options: ['Small', 'Medium', 'Large'], placeholder: 'Choose a size', required: true }],
  }),
  Checkbox: def({
    type: 'Checkbox',
    label: 'Checkbox',
    category: 'forms',
    description:
      'A tick box with a text, for consent or yes/no. Optional link after the text: linkLabel and href together, newTab opens it in a new tab. name is the field name, in Latin letters.',
    schema: CheckboxSchema,
    defaults: { name: 'agree', label: 'I agree', required: false, defaultChecked: false },
    examples: [{ name: 'terms', label: 'I accept the', linkLabel: 'terms and conditions', href: '/terms', newTab: true, required: true }],
  }),
  Switcher: def({
    type: 'Switcher',
    label: 'Switcher',
    category: 'forms',
    description:
      'Choices shown all at once, the visitor picks one: as buttons or radio buttons. 2 to 8 different options; defaultValue is one of them. direction is row or column, per device. name is the field name, in Latin letters.',
    schema: SwitcherSchema,
    defaults: { name: 'choice', label: 'Choose one', options: ['Option 1', 'Option 2'], appearance: 'buttons', direction: 'row', required: false },
    examples: [
      { name: 'size', label: 'Size', options: ['S', 'M', 'L'], defaultValue: 'M', appearance: 'buttons', direction: 'row', adaptive: { mobile: { direction: 'column' } }, required: true },
    ],
  }),
};
