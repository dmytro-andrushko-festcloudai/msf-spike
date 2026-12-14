import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MAX_CUSTOM_CSS, SizeValue } from './layout';
import {
  MAX_DISPLAY_NAME,
  adaptive,
  adaptiveKeysOf,
  advancedProps,
  alignProps,
  blockSchema,
  identityProps,
  lookProps,
  sizeProps,
  spacingProps,
  textStyleProps,
} from './props';

const ok = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;
const keys = (schema: z.ZodObject) => Object.keys(schema.shape).sort();

describe('the shared prop sets', () => {
  it('declare the Meta4 field names', () => {
    expect(Object.keys(sizeProps).sort()).toEqual(
      ['hidden', 'widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight'].sort(),
    );
    expect(Object.keys(alignProps).sort()).toEqual(['horizontalAlign', 'verticalAlign']);
    expect(Object.keys(spacingProps).sort()).toEqual(['margin', 'padding']);
    expect(Object.keys(lookProps).sort()).toEqual(['bgColor', 'borderColor', 'borderRadius']);
    expect(Object.keys(advancedProps)).toEqual(['customCss']);
    expect(Object.keys(identityProps)).toEqual(['displayName']);
    expect(Object.keys(textStyleProps).sort()).toEqual(['align', 'color']);
  });

  it('accept only the declared enum values', () => {
    for (const k of ['widthMode', 'heightMode'] as const) {
      for (const v of ['fill', 'hug', 'fixed']) expect(ok(sizeProps[k], v)).toBe(true);
      expect(ok(sizeProps[k], 'auto')).toBe(false);
    }
    for (const k of ['horizontalAlign', 'verticalAlign'] as const) {
      for (const v of ['start', 'center', 'end', 'space-between', 'stretch']) expect(ok(alignProps[k], v)).toBe(true);
      expect(ok(alignProps[k], 'left')).toBe(false);
    }
  });

  it('are all optional', () => {
    const all = z.strictObject({
      ...sizeProps,
      ...alignProps,
      ...spacingProps,
      ...lookProps,
      ...advancedProps,
      ...identityProps,
      ...textStyleProps,
    });
    expect(ok(all, {})).toBe(true);
  });

  it('customCss is capped at MAX_CUSTOM_CSS characters', () => {
    expect(ok(advancedProps.customCss, 'a'.repeat(MAX_CUSTOM_CSS))).toBe(true);
    expect(ok(advancedProps.customCss, 'a'.repeat(MAX_CUSTOM_CSS + 1))).toBe(false);
  });
});

describe('displayName', () => {
  it('takes a readable name up to the limit', () => {
    expect(ok(identityProps.displayName, 'Subscribe popup')).toBe(true);
    expect(ok(identityProps.displayName, 'é'.repeat(MAX_DISPLAY_NAME))).toBe(true);
  });

  it.each([
    ['too long', 'a'.repeat(MAX_DISPLAY_NAME + 1)],
    ['a line break', 'a\nb'],
    ['a tab', 'a\tb'],
    ['a NUL', 'a\u0000b'],
    ['a line separator', 'a b'],
    ['a paragraph separator', 'a b'],
    ['a C1 control', 'a\u0085b'],
  ])('refuses %s with a message a person can act on', (_name, value) => {
    const result = identityProps.displayName.safeParse(value);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]!.message).toBe(`Name: up to ${MAX_DISPLAY_NAME} characters, no line breaks`);
    }
  });
});

describe('blockSchema', () => {
  const schema = blockSchema(
    { gap: adaptive(SizeValue.optional()), label: z.string() },
    { size: true, spacing: true, look: true, advanced: true, identity: true },
  );

  it('has the own props, the chosen sets and adaptive, and nothing else', () => {
    expect(keys(schema)).toEqual(
      [
        'gap', 'label', 'hidden', 'widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth',
        'minHeight', 'maxHeight', 'padding', 'margin', 'bgColor', 'borderColor', 'borderRadius',
        'customCss', 'displayName', 'adaptive',
      ].sort(),
    );
  });

  it('adds the alignment and text style sets only where asked for', () => {
    expect(keys(schema)).not.toContain('horizontalAlign');
    expect(keys(schema)).not.toContain('color');
    const container = blockSchema({}, { size: true, align: true, textStyle: true });
    expect(keys(container)).toEqual(expect.arrayContaining(['horizontalAlign', 'verticalAlign', 'color', 'align']));
  });

  it('is strict about unknown props', () => {
    expect(ok(schema, { label: 'x', nope: 1 })).toBe(false);
    expect(ok(schema, { label: 'x' })).toBe(true);
  });

  it('refuses a prop that an own declaration and a set both define, naming it', () => {
    expect(() => blockSchema({ padding: SizeValue.optional() }, { spacing: true })).toThrow(/"padding"/);
    expect(() => blockSchema({ adaptive: z.string() }, {})).toThrow(/"adaptive"/);
  });

  describe('adaptive overrides', () => {
    it('accept the flagged keys from the sets and from the block', () => {
      expect(
        ok(schema, {
          label: 'x',
          adaptive: { tablet: { gap: '8px' }, mobile: { padding: '4px', hidden: true, width: '10px' } },
        }),
      ).toBe(true);
    });

    it('refuse keys that are not flagged, even when the block has them', () => {
      for (const key of ['customCss', 'displayName', 'bgColor', 'label']) {
        expect(ok(schema, { label: 'x', adaptive: { mobile: { [key]: 'x' } } }), key).toBe(false);
      }
      expect(ok(schema, { label: 'x', adaptive: { desktop: {} } })).toBe(false);
    });

    it('validate values with the field rules', () => {
      expect(ok(schema, { label: 'x', adaptive: { mobile: { padding: '8' } } })).toBe(false);
    });

    it('do not bring field defaults back: an empty override changes nothing', () => {
      const withDefault = blockSchema({ direction: adaptive(z.enum(['row', 'column']).default('column')) }, {});
      expect(withDefault.parse({ adaptive: { mobile: {} } })).toEqual({ direction: 'column', adaptive: { mobile: {} } });
    });
  });
});

describe('adaptiveKeysOf', () => {
  it('lists the flagged keys of a schema', () => {
    const schema = blockSchema(
      { gap: adaptive(SizeValue.optional()), label: z.string() },
      { size: true, align: true, spacing: true, look: true, advanced: true },
    );
    expect(adaptiveKeysOf(schema).sort()).toEqual(
      [
        'gap', 'hidden', 'widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight',
        'maxHeight', 'horizontalAlign', 'verticalAlign', 'padding', 'margin',
      ].sort(),
    );
  });

  it('is empty for a schema with nothing flagged', () => {
    expect(adaptiveKeysOf(blockSchema({ label: z.string() }, {}))).toEqual([]);
  });
});
