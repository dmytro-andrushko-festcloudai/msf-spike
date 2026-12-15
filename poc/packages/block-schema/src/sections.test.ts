import { describe, expect, it } from 'vitest';
import { SECTION_TYPES, pageJsonSchema, validatePage } from './index';

const leaf = (id: string) => ({ type: 'Text', props: { id, text: 'Hello' } });
const section = (type: string, id: string, children: unknown[] = [], extra: object = {}) => ({
  type,
  props: { id, as: 'section', children, ...extra },
});
const page = (...content: unknown[]) => ({ content, root: { props: {} } });

describe('section node types', () => {
  it.each(SECTION_TYPES)('%s is accepted at the top level and inside a Stack', (type) => {
    expect(validatePage(page(section(type, 'a', [leaf('b')]))).ok).toBe(true);
    const nested = { type: 'Stack', props: { id: 's', children: [section(type, 'a', [leaf('b')])] } };
    expect(validatePage(page(nested)).ok).toBe(true);
  });

  it('accepts a section inside a section and finds duplicate ids inside it', () => {
    expect(validatePage(page(section('HeroSection', 'a', [section('CtaSection', 'b', [leaf('c')])]))).ok).toBe(true);
    const dup = validatePage(page(section('HeroSection', 'a', [section('CtaSection', 'b', [leaf('a')])])));
    expect(dup.ok).toBe(false);
  });

  it('omitted "as" becomes "section"; any other tag is rejected', () => {
    const r = validatePage(page({ type: 'HeroSection', props: { id: 'a', children: [] } }));
    expect(r.ok && (r.data.content[0]!.props as { as?: string }).as).toBe('section');
    expect(validatePage(page(section('HeroSection', 'a', [], { as: 'div' }))).ok).toBe(false);
  });

  it('validates the section props like a Stack (colours, links, custom CSS, unknown keys)', () => {
    expect(validatePage(page(section('CtaSection', 'a', [], { bgColor: 'red' }))).ok).toBe(false);
    expect(validatePage(page(section('CtaSection', 'a', [], { bgColor: 'var(--color-primary-default)' }))).ok).toBe(true);
    expect(validatePage(page(section('CtaSection', 'a', [], { extra: 1 }))).ok).toBe(false);
    expect(validatePage(page(section('CtaSection', 'a', [], { customCss: '& { background-image: url(x) }' }))).ok).toBe(false);
    expect(validatePage(page(section('CtaSection', 'a', [{ type: 'Button', props: { id: 'b', label: 'x', href: 'javascript:1' } }]))).ok).toBe(false);
  });

  it('refuses to nest deeper than the limit through sections too', () => {
    let node: unknown = leaf('leaf');
    for (let i = 0; i < 13; i++) node = section('TextSection', `s${i}`, [node]);
    expect(validatePage(page(node)).ok).toBe(false);
  });
});

describe('page JSON Schema with sections', () => {
  const schema = pageJsonSchema({ title: 60, description: 160 });
  const json = JSON.stringify(schema);

  it('stays under 66 000 bytes: the section types reference one shared props schema', () => {
    expect(json.length).toBeLessThan(66_000);
    expect(json.split('"SectionProps"').length - 1).toBeLessThanOrEqual(1);
  });

  it('lists every section name once as a node type', () => {
    for (const type of SECTION_TYPES) {
      expect(json.split(`"type":{"type":"string","const":"${type}"}`).length - 1).toBe(1);
    }
  });
});
