import { describe, expect, it } from 'vitest';
import { LAYOUT_TYPES, layoutDefinitions } from './layout-blocks';
import { blockDefinitions } from './blocks';
import { validateTree } from './tree-rules';
import { validatePage, type PageNode } from './validate';

type LayoutType = (typeof LAYOUT_TYPES)[number];
const parse = (type: LayoutType, props: unknown) => layoutDefinitions[type].schema.safeParse(props);
const valid = (type: LayoutType, props: unknown) => parse(type, props).success;
const messages = (type: LayoutType, props: unknown) => {
  const result = parse(type, props);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe('LAYOUT_TYPES', () => {
  it('lists the containers that come after Stack and Grid, each a registered block of the layout category', () => {
    expect(LAYOUT_TYPES).toEqual(['Accordion']);
    for (const type of LAYOUT_TYPES) expect(blockDefinitions[type].category, type).toBe('layout');
    expect(Object.keys(layoutDefinitions)).toEqual([...LAYOUT_TYPES]);
  });
});

describe('Accordion', () => {
  const ITEM = { question: 'How do I order?', answer: 'Add a product to the cart.' };
  const MIN = { items: [ITEM] };
  const issues = (props: Record<string, unknown>) =>
    validateTree([{ type: 'Accordion', props: { id: 'acc', ...props } } as PageNode]).map((i) => i.message);

  it('takes questions with answers, one open at a time unless asked otherwise', () => {
    expect(parse('Accordion', MIN).data).toMatchObject({ ...MIN, allowMultiple: false });
  });

  it('takes from 1 to 30 questions', () => {
    expect(valid('Accordion', { items: [] })).toBe(false);
    expect(messages('Accordion', { items: [] })).toContain('Add at least one question');
    expect(valid('Accordion', { items: Array.from({ length: 30 }, () => ITEM) })).toBe(true);
    expect(valid('Accordion', { items: Array.from({ length: 31 }, () => ITEM) })).toBe(false);
  });

  it('limits the question to 200 and the answer to 2000 characters, and wants both', () => {
    expect(valid('Accordion', { items: [{ question: 'q'.repeat(200), answer: 'a'.repeat(2000) }] })).toBe(true);
    expect(valid('Accordion', { items: [{ question: 'q'.repeat(201), answer: 'a' }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: 'q', answer: 'a'.repeat(2001) }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: '', answer: 'a' }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: 'q', answer: '' }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: 'q', answer: 'a', extra: 1 }] })).toBe(false);
  });

  it('shows script text as plain text', () => {
    expect(valid('Accordion', { items: [{ question: '<script>alert(1)</script>', answer: '<img src=x onerror=alert(1)>' }] })).toBe(true);
  });

  it('takes the open question as a number from 1 to 30', () => {
    for (const openItem of [1, 30]) expect(valid('Accordion', { ...MIN, openItem }), String(openItem)).toBe(true);
    for (const openItem of [0, 31, 1.5, '1']) expect(valid('Accordion', { ...MIN, openItem }), String(openItem)).toBe(false);
  });

  it('wants the question open at the start to be one of the questions', () => {
    expect(issues({ ...MIN, openItem: 1 })).toEqual([]);
    expect(issues({ ...MIN, openItem: 2 })).toContain('Choose one of the questions');
    expect(issues(MIN)).toEqual([]);
  });

  it('refuses unknown fields and keeps the shared layout and look props', () => {
    expect(valid('Accordion', { ...MIN, onClick: 'x' })).toBe(false);
    expect(valid('Accordion', { ...MIN, widthMode: 'fill', padding: '8px', bgColor: '#ffffff', customCss: '' })).toBe(true);
  });

  it('has valid defaults and examples, and passes page validation', () => {
    const d = blockDefinitions.Accordion;
    expect(d.schema.safeParse(d.defaults).success).toBe(true);
    for (const e of d.examples) {
      expect(d.schema.safeParse(e).success).toBe(true);
      const page = [{ type: 'Accordion', props: { id: 'acc', ...(e as object) } }] as PageNode[];
      expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
      expect(validateTree(page)).toEqual([]);
    }
  });

  it('cannot sit inside a clickable container', () => {
    const tree = [
      { type: 'Stack', props: { id: 's', href: '/a', children: [{ type: 'Accordion', props: { id: 'acc', ...MIN } }] } },
    ] as PageNode[];
    expect(validateTree(tree).map((i) => i.message)).toEqual(['A clickable container cannot hold buttons, links or inputs']);
  });
});
