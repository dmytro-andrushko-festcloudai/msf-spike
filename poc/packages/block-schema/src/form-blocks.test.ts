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
    expect(FORM_TYPES).toEqual(['Select']);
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
