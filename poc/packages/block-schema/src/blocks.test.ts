import { expect, it } from 'vitest';
import { BLOCK_TYPES, blockDefinitions } from './index';

it("every definition's defaults and examples satisfy its own schema", () => {
  for (const type of BLOCK_TYPES) {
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
