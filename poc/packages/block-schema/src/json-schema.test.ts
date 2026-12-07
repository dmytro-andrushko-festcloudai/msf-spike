import { expect, it } from 'vitest';
import { BLOCK_TYPES, blocksJsonSchema } from './index';

it('blocksJsonSchema has an entry per BLOCK_TYPES with type "object"', () => {
  const schemas = blocksJsonSchema();
  for (const type of BLOCK_TYPES) {
    expect(schemas[type]).toMatchObject({ type: 'object' });
  }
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
