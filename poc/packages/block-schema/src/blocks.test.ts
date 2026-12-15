import { expect, it } from 'vitest';
import { ALL_BLOCK_TYPES, BLOCK_TYPES, PRIMITIVE_TYPES, SECTION_TYPES, blockDefinitions, listBlockMeta } from './index';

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
  const header = (href: string) => blockDefinitions.Header.schema.safeParse({ logoText: 'L', links: [{ label: 'a', href }] }).success;
  expect(header('//evil.com')).toBe(false);
  expect(header('/\\evil.com')).toBe(false);
  expect(header('/x')).toBe(true);
  expect(header('https://x')).toBe(true);
});

it('ALL_BLOCK_TYPES is the thirteen flat blocks, the twenty-one primitives and the six sections', () => {
  expect(BLOCK_TYPES).toHaveLength(13);
  expect(ALL_BLOCK_TYPES).toEqual([...BLOCK_TYPES, ...PRIMITIVE_TYPES, ...SECTION_TYPES]);
  expect(Object.keys(blockDefinitions)).toHaveLength(40);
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
