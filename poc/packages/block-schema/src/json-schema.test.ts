import { describe, expect, it } from 'vitest';
import { ALL_BLOCK_TYPES, PRIMITIVE_TYPES, blocksJsonSchema, pageJsonSchema, validatePage } from './index';

it('blocksJsonSchema has an entry per BLOCK_TYPES with type "object"', () => {
  const schemas = blocksJsonSchema();
  for (const type of ALL_BLOCK_TYPES) {
    expect(schemas[type]).toMatchObject({ type: 'object' });
  }
  expect(Object.keys(schemas)).toHaveLength(34);
});

it('exports the primitives with the media pattern on src and the Href pattern on href', () => {
  const schemas = blocksJsonSchema() as Record<string, any>;
  for (const type of PRIMITIVE_TYPES) expect(schemas[type]).toBeDefined();
  expect(typeof schemas.Image.properties.src.pattern).toBe('string');
  const hrefPatterns = (schemas.Button.properties.href.anyOf as { pattern?: string }[]).map((s) => s.pattern);
  expect(hrefPatterns).toHaveLength(2);
  for (const pattern of hrefPatterns) expect(typeof pattern).toBe('string');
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

describe('pageJsonSchema', () => {
  const schema = pageJsonSchema({ title: 60, description: 160 }) as Record<string, any>;
  const json = JSON.stringify(schema);

  const resolve = (ref: string) => {
    expect(ref.startsWith('#')).toBe(true);
    let node: any = schema;
    for (const part of ref.slice(1).split('/').filter(Boolean)) node = node?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
    return node;
  };
  const refs = (value: unknown, out: string[] = []): string[] => {
    if (Array.isArray(value)) value.forEach((v) => refs(v, out));
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (k === '$ref') out.push(v as string);
        else refs(v, out);
      }
    }
    return out;
  };

  it('has no $schema key and every $ref resolves inside the document', () => {
    expect(json).not.toContain('"$schema"');
    const all = refs(schema);
    expect(all.length).toBeGreaterThan(0);
    for (const ref of all) expect(resolve(ref)).toBeDefined();
  });

  it('gives the agent the limits of the form fields', () => {
    const defs = schema.$defs as Record<string, any>;
    const variant = (type: string) => JSON.stringify(Object.values(defs).flatMap((d: any) => d.oneOf ?? []).find((v: any) => v.properties?.type?.const === type));
    expect(variant('Switcher')).toContain('"maxItems":8');
    expect(variant('Select')).toContain('"maxItems":100');
    expect(variant('Checkbox')).toContain('linkLabel');
  });

  it('gives the agent the limits of the layout containers', () => {
    const defs = schema.$defs as Record<string, any>;
    const variant = (type: string) => JSON.stringify(Object.values(defs).flatMap((d: any) => d.oneOf ?? []).find((v: any) => v.properties?.type?.const === type));
    expect(variant('Accordion')).toContain('"maxItems":30');
    expect(variant('List')).toContain('"maxItems":100');
    expect(variant('List')).toContain('"maximum":50');
    const carousel = Object.values(defs).flatMap((d: any) => d.oneOf ?? []).find((v: any) => v.properties?.type?.const === 'Carousel');
    expect(defs[carousel.properties.props.properties.slidesPerView.$ref.split('/').pop()]).toMatchObject({ minimum: 1, maximum: 6 });
  });

  it('keeps the root contract', () => {
    expect(schema.type).toBe('object');
    expect(schema.required).toEqual(['content', 'root']);
    expect(schema.properties.root.required).toEqual(['props']);
    expect(schema.properties.root.properties.props.properties.title.maxLength).toBe(60);
    expect(schema.properties.root.properties.props.properties.description.maxLength).toBe(160);
  });

  it('contains every block type once', () => {
    for (const type of ALL_BLOCK_TYPES) {
      expect(json.split(`"type":{"type":"string","const":"${type}"}`).length - 1).toBe(1);
    }
  });

  it('describes children as a recursive reference and stays under 60 KB', () => {
    expect(json.length).toBeLessThan(60_000);
    expect(JSON.stringify(schema.properties.content)).toContain('$ref');
  });

  it('describes a style prop shared by many blocks once and points the other blocks at it', () => {
    const widthModes = json.split('"widthMode":').length - 1;
    const refs = json.split('"widthMode":{"$ref"').length - 1;
    expect(widthModes).toBeGreaterThan(10);
    expect(refs).toBe(widthModes);
  });

  it('points Stack children back at the node definition', () => {
    const defs = schema.$defs as Record<string, any>;
    const stack = defs.__schema0.oneOf.find((v: any) => v.properties.type.const === 'Stack');
    expect(stack.properties.props.properties.children.items).toEqual({ $ref: '#/$defs/__schema0' });
    expect(stack.properties.props.required).toContain('id');
  });

  it('is the same schema for a call without limits, minus the root maxLength', () => {
    const bare = JSON.stringify(pageJsonSchema());
    expect(bare).not.toContain('"maxLength":60');
  });
});

describe('product binding in the agent schema', () => {
  it('lists the sources and addToCart', () => {
    const json = JSON.stringify(pageJsonSchema());
    for (const s of ['product.name', 'product.price', 'product.compareAtPrice', 'product.stockStatus', 'product.image', 'addToCart']) {
      expect(json).toContain(`"${s}"`);
    }
  });

  it('validates a page whose Text has a source', () => {
    const page = { root: { props: {} }, content: [{ type: 'Text', props: { id: 't1', text: 'x', source: 'product.price' } }] };
    expect(validatePage(page).ok).toBe(true);
  });
});
