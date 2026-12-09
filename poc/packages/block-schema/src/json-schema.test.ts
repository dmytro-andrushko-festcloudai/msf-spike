import { expect, it } from 'vitest';
import { ALL_BLOCK_TYPES, PRIMITIVE_TYPES, blocksJsonSchema } from './index';

it('blocksJsonSchema has an entry per BLOCK_TYPES with type "object"', () => {
  const schemas = blocksJsonSchema();
  for (const type of ALL_BLOCK_TYPES) {
    expect(schemas[type]).toMatchObject({ type: 'object' });
  }
  expect(Object.keys(schemas)).toHaveLength(12);
});

it('exports the primitives with the Href pattern on src and href', () => {
  const schemas = blocksJsonSchema() as Record<string, any>;
  for (const type of PRIMITIVE_TYPES) expect(schemas[type]).toBeDefined();
  expect(typeof schemas.Image.properties.src.pattern).toBe('string');
  expect(typeof schemas.Button.properties.href.pattern).toBe('string');
  expect(schemas.Stack.properties.as.enum).toEqual(['div', 'section', 'header', 'footer', 'nav', 'form']);
});

it('exports the Href rule as a pattern on link fields', () => {
  const schemas = blocksJsonSchema() as Record<string, any>;
  const patterns = [
    schemas.Banner.properties.ctaHref.pattern,
    schemas.Header.properties.links.items.properties.href.pattern,
  ];
  for (const pattern of patterns) {
    expect(typeof pattern).toBe('string');
    const re = new RegExp(pattern);
    expect(re.test('javascript:alert(1)')).toBe(false);
    expect(re.test('/x')).toBe(true);
    expect(re.test('https://a.b')).toBe(true);
    expect(re.test('//evil.com')).toBe(false);
    expect(re.test('/\\evil.com')).toBe(false);
  }
});
