import { expect, it } from 'vitest';
import { ALL_BLOCK_TYPES, BLOCK_TYPES, PRIMITIVE_TYPES, SECTION_TYPES, blockDefinitions, listBlockMeta, validatePage } from './index';

it("every definition's defaults and examples satisfy its own schema", () => {
  for (const type of ALL_BLOCK_TYPES) {
    const def = blockDefinitions[type];
    expect(def.type).toBe(type);
    expect(def.schema.safeParse(def.defaults).success).toBe(true);
    expect(def.examples.length).toBeGreaterThan(0);
    for (const ex of def.examples) expect(def.schema.safeParse(ex).success).toBe(true);
  }
});

it('Href rejects protocol-relative and backslash hosts but accepts paths and https', () => {
  const header = (href: string) => blockDefinitions.Link.schema.safeParse({ text: 'a', href }).success;
  expect(header('//evil.com')).toBe(false);
  expect(header('/\\evil.com')).toBe(false);
  expect(header('/x')).toBe(true);
  expect(header('https://x')).toBe(true);
});

it('ALL_BLOCK_TYPES is the two flat blocks, the twenty-three primitives and the six sections', () => {
  expect(BLOCK_TYPES).toHaveLength(2);
  expect(ALL_BLOCK_TYPES).toEqual([...BLOCK_TYPES, ...PRIMITIVE_TYPES, ...SECTION_TYPES]);
  expect(Object.keys(blockDefinitions)).toHaveLength(31);
});

it('has no old product blocks: the product page is made of text, a number field and a button', () => {
  for (const type of ['ProductSection', 'ProductTitle', 'ProductPrice', 'BuyButton', 'ProductDescription', 'StockStatus']) {
    expect(Object.keys(blockDefinitions), type).not.toContain(type);
    const result = validatePage({ root: { props: {} }, content: [{ type, props: { id: 'x' } }] });
    expect(result.ok, type).toBe(false);
  }
});

it('has no Banner, RichText, ContactForm, form section, Header or Footer: sections, Text and the site layout replace them', () => {
  for (const type of ['Banner', 'RichText', 'ContactForm', 'FormSection', 'Header', 'Footer']) {
    expect([...ALL_BLOCK_TYPES], type).not.toContain(type);
    expect(validatePage({ root: { props: {} }, content: [{ type, props: { id: 'x' } }] }).ok, type).toBe(false);
  }
  expect([...SECTION_TYPES]).toEqual(['HeroSection', 'FeaturesSection', 'SplitSection', 'CtaSection', 'TextSection', 'ContactSection']);
});

it('listBlockMeta includes the primitives with English descriptions', () => {
  const meta = listBlockMeta();
  expect(meta.map((m) => m.type)).toEqual([...ALL_BLOCK_TYPES]);
  for (const type of PRIMITIVE_TYPES) {
    const m = meta.find((x) => x.type === type)!;
    expect(['layout', 'content', 'forms', 'commerce']).toContain(m.category);
    expect(m.description).not.toMatch(/[\u0400-\u04FF]/);
    expect(m.description.length).toBeGreaterThan(0);
    expect(m.examples.length).toBeGreaterThan(0);
  }
});

it('lists the sections in the sections category with English text and examples', () => {
  const meta = listBlockMeta();
  for (const type of SECTION_TYPES) {
    const m = meta.find((x) => x.type === type)!;
    expect(m.category).toBe('sections');
    expect(m.label).toMatch(/ section$/);
    expect(m.description).not.toMatch(/[\u0400-\u04FF]/);
    expect(m.examples.length).toBeGreaterThan(0);
  }
});
