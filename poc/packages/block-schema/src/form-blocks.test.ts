import { describe, expect, it } from 'vitest';
import { FORM_TYPES, formDefinitions } from './form-blocks';
import { blockDefinitions } from './blocks';
import { validateTree } from './tree-rules';
import { validatePage, type PageNode } from './validate';

const parse = (type: (typeof FORM_TYPES)[number], props: unknown) => formDefinitions[type].schema.safeParse(props);
const valid = (type: (typeof FORM_TYPES)[number], props: unknown) => parse(type, props).success;
const messages = (type: (typeof FORM_TYPES)[number], props: unknown) => {
  const result = parse(type, props);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe('FORM_TYPES', () => {
  it('lists the form fields that come after Input, each a registered block of the forms category', () => {
    expect(FORM_TYPES).toEqual(['Form', 'Select', 'Checkbox', 'Switcher']);
    for (const type of FORM_TYPES) expect(blockDefinitions[type].category, type).toBe('forms');
    expect(Object.keys(formDefinitions)).toEqual([...FORM_TYPES]);
  });
});

describe('Select', () => {
  const MIN = { name: 'size', options: ['Small', 'Large'] };

  it('accepts a name and two options, and defaults to a field that is not required', () => {
    expect(parse('Select', MIN).data).toMatchObject({ name: 'size', options: ['Small', 'Large'], required: false });
  });

  it('keeps the field name to a letter, then letters, digits, "_" or "-"', () => {
    for (const name of ['a', 'A_b-1', 'a'.repeat(64)]) expect(valid('Select', { ...MIN, name }), name).toBe(true);
    for (const name of ['', '1a', '_a', 'a b', 'a.b', 'a'.repeat(65), 'a"b']) expect(valid('Select', { ...MIN, name }), name).toBe(false);
  });

  it('takes from two to a hundred options', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `Option ${i}`);
    expect(valid('Select', { ...MIN, options: many(2) })).toBe(true);
    expect(valid('Select', { ...MIN, options: many(100) })).toBe(true);
    for (const options of [[], ['One'], many(101), many(500)]) expect(valid('Select', { ...MIN, options }), String(options.length)).toBe(false);
    expect(messages('Select', { ...MIN, options: ['One'] })).toContain('Add at least two options');
    expect(messages('Select', { ...MIN, options: [] })).toContain('Add at least two options');
  });

  it('keeps each option to 1 to 80 characters on one line', () => {
    expect(valid('Select', { ...MIN, options: ['a', 'b'.repeat(80)] })).toBe(true);
    for (const bad of ['', ' ', 'a'.repeat(81), 'two\nlines', 'tab\there', 'sep arator']) {
      expect(valid('Select', { ...MIN, options: ['Fine', bad] }), JSON.stringify(bad)).toBe(false);
    }
    expect(messages('Select', { ...MIN, options: ['Fine', ''] })).toContain('Each option: 1 to 80 characters on one line');
  });

  it('asks for different options, ignoring spaces around them', () => {
    expect(valid('Select', { ...MIN, options: ['Same', 'Same'] })).toBe(false);
    expect(valid('Select', { ...MIN, options: ['Same', ' Same '] })).toBe(false);
    expect(valid('Select', { ...MIN, options: ['Same', 'same'] })).toBe(true);
    expect(messages('Select', { ...MIN, options: ['Same', 'Same'] })).toContain('Each option must be different');
  });

  it('takes a label, a hint and required within their limits, and nothing it does not know', () => {
    expect(valid('Select', { ...MIN, label: 'a'.repeat(120), placeholder: 'a'.repeat(80), required: true })).toBe(true);
    expect(valid('Select', { ...MIN, label: 'a'.repeat(121) })).toBe(false);
    expect(valid('Select', { ...MIN, placeholder: 'a'.repeat(81) })).toBe(false);
    expect(valid('Select', { ...MIN, required: 'yes' })).toBe(false);
    for (const extra of [{ multiple: true }, { type: 'text' }, { value: 'Small' }, { onChange: 'x' }]) expect(valid('Select', { ...MIN, ...extra }), JSON.stringify(extra)).toBe(false);
  });

  it('keeps the shared layout and look props, so it sizes and styles like the other fields', () => {
    expect(valid('Select', { ...MIN, widthMode: 'fill', padding: '8px', bgColor: '#ffffff', borderRadius: '4px', customCss: '' })).toBe(true);
  });

  it('is a page block whose defaults and examples are valid', () => {
    const def = blockDefinitions.Select;
    expect(def.schema.safeParse(def.defaults).success).toBe(true);
    for (const example of def.examples) expect(def.schema.safeParse(example).success).toBe(true);
    const page = [{ type: 'Select', props: { id: 's', ...(def.defaults as object) } }] as PageNode[];
    expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
    expect(validateTree(page)).toEqual([]);
  });

  it('accepts a script as an option text: the schema checks characters, and the renderer shows it as text', () => {
    expect(valid('Select', { ...MIN, options: ['<script>alert(1)</script>', 'Fine'] })).toBe(true);
  });
});

describe('Checkbox', () => {
  const MIN = { name: 'agree', label: 'I agree' };
  const issues = (props: Record<string, unknown>) =>
    validateTree([{ type: 'Checkbox', props: { id: 'c', ...props } } as PageNode]).map((i) => i.message);

  it('needs a name and a label, and defaults to unticked and not required', () => {
    expect(parse('Checkbox', MIN).data).toMatchObject({ ...MIN, required: false, defaultChecked: false });
    expect(valid('Checkbox', { name: 'agree' })).toBe(false);
    expect(valid('Checkbox', { ...MIN, label: '' })).toBe(false);
    expect(valid('Checkbox', { ...MIN, label: 'a'.repeat(201) })).toBe(false);
    expect(valid('Checkbox', { ...MIN, name: '1bad' })).toBe(false);
  });

  it('limits the link text and takes only safe links', () => {
    expect(valid('Checkbox', { ...MIN, linkLabel: 'Terms', href: '/terms' })).toBe(true);
    expect(valid('Checkbox', { ...MIN, linkLabel: 'Terms', href: 'https://example.com/terms', newTab: true })).toBe(true);
    expect(valid('Checkbox', { ...MIN, linkLabel: 'a'.repeat(81), href: '/terms' })).toBe(false);
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', 'https://a b.com']) {
      expect(valid('Checkbox', { ...MIN, linkLabel: 'T', href }), href).toBe(false);
    }
  });

  it('refuses unknown fields and shows script text as plain text', () => {
    expect(valid('Checkbox', { ...MIN, onClick: 'x' })).toBe(false);
    expect(valid('Checkbox', { name: 'a', label: '<script>alert(1)</script>' })).toBe(true);
  });

  it('asks for the link text and the address together', () => {
    expect(issues({ ...MIN, linkLabel: 'Terms' })).toContain('Add the link address too');
    expect(issues({ ...MIN, href: '/terms' })).toContain('Add the link text too');
    expect(issues({ ...MIN, linkLabel: 'Terms', href: '/terms' })).toEqual([]);
    expect(issues(MIN)).toEqual([]);
  });

  it('has valid defaults and examples, and passes page validation', () => {
    const d = blockDefinitions.Checkbox;
    expect(d.schema.safeParse(d.defaults).success).toBe(true);
    for (const e of d.examples) {
      expect(d.schema.safeParse(e).success).toBe(true);
      const page = [{ type: 'Checkbox', props: { id: 'c', ...(e as object) } }] as PageNode[];
      expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
      expect(validateTree(page)).toEqual([]);
    }
  });
});

describe('Switcher', () => {
  const MIN = { name: 'size', options: ['S', 'M', 'L'] };
  const issues = (props: Record<string, unknown>) =>
    validateTree([{ type: 'Switcher', props: { id: 'sw', ...props } } as PageNode]).map((i) => i.message);

  it('defaults to buttons laid out in a row, not required', () => {
    expect(parse('Switcher', MIN).data).toMatchObject({ ...MIN, appearance: 'buttons', direction: 'row', required: false });
  });

  it('takes from 2 to 8 different options', () => {
    expect(valid('Switcher', { ...MIN, options: ['S'] })).toBe(false);
    expect(valid('Switcher', { ...MIN, options: Array.from({ length: 8 }, (_, i) => `O${i}`) })).toBe(true);
    expect(valid('Switcher', { ...MIN, options: Array.from({ length: 9 }, (_, i) => `O${i}`) })).toBe(false);
    expect(messages('Switcher', { ...MIN, options: ['S', 'S'] })).toContain('Each option must be different');
    expect(valid('Switcher', { ...MIN, options: ['<script>alert(1)</script>', 'b'] })).toBe(true);
  });

  it('takes only the two appearances and the two directions, also per device', () => {
    for (const appearance of ['buttons', 'radio']) expect(valid('Switcher', { ...MIN, appearance })).toBe(true);
    expect(valid('Switcher', { ...MIN, appearance: 'tabs' })).toBe(false);
    expect(valid('Switcher', { ...MIN, direction: 'column', adaptive: { mobile: { direction: 'column' } } })).toBe(true);
    expect(valid('Switcher', { ...MIN, direction: 'diagonal' })).toBe(false);
    expect(valid('Switcher', { ...MIN, name: '1x' })).toBe(false);
    expect(valid('Switcher', { ...MIN, extra: 1 })).toBe(false);
  });

  it('wants the option chosen at the start to be one of the options', () => {
    expect(issues({ ...MIN, defaultValue: 'M' })).toEqual([]);
    expect(issues({ ...MIN, defaultValue: 'XL' })).toContain('Choose one of the options');
    expect(issues(MIN)).toEqual([]);
  });

  it('has valid defaults and examples, and passes page validation', () => {
    const d = blockDefinitions.Switcher;
    expect(d.schema.safeParse(d.defaults).success).toBe(true);
    for (const e of d.examples) {
      expect(d.schema.safeParse(e).success).toBe(true);
      const page = [{ type: 'Switcher', props: { id: 'sw', ...(e as object) } }] as PageNode[];
      expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
      expect(validateTree(page)).toEqual([]);
    }
  });
});

describe('field names and the fields the site adds itself', () => {
  it('cannot be the name of the language or the trap field, which start with an underscore', () => {
    for (const name of ['_locale', '_gotcha']) {
      expect(valid('Select', { name, options: ['A', 'B'] }), name).toBe(false);
      expect(valid('Checkbox', { name, label: 'x' }), name).toBe(false);
      expect(valid('Switcher', { name, options: ['A', 'B'] }), name).toBe(false);
      expect(validatePage({ root: { props: { title: 'T' } }, content: [{ type: 'Input', props: { id: 'i', name } }] }).ok, name).toBe(false);
    }
  });
});
