import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ColorValue,
  MAX_CUSTOM_CSS,
  MAX_DEPTH,
  MAX_NODES,
  NodeId,
  SizeValue,
  SpacingValue,
} from './layout';

const ok = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;

describe('SizeValue', () => {
  it.each(['0', 'auto', '12px', '1.5rem', '100%', '50vw', '2em', '10vh'])('accepts %s', (v) => {
    expect(ok(SizeValue, v)).toBe(true);
  });
  it.each(['12', '1e3px', 'calc(1px)', '12 px', '-', '', '10px;', '-4px', '1.px', 'px'])('rejects %j', (v) => {
    expect(ok(SizeValue, v)).toBe(false);
  });
  it.each(['var(--space-1)', 'var(--space-3)', 'var(--space-6)', 'var(--radius-sm)', 'var(--radius-md)', 'var(--radius-lg)', 'var(--radius-full)'])(
    'accepts the theme token %s',
    (v) => {
      expect(ok(SizeValue, v)).toBe(true);
    },
  );
  it.each([
    'var(--space-0)',
    'var(--space-7)',
    'var(--space-9)',
    'var(--radius-xl)',
    'var(--radius)',
    'var(--font-body)',
    'var(--color-text)',
    'var(--x)',
    'var(--space-3);color:red',
    'var(--space-3 )',
    ' var(--space-3)',
    'var(--space-3) var(--space-3)',
    'VAR(--space-3)',
    'var(--space-3',
  ])('rejects %j', (v) => {
    expect(ok(SizeValue, v)).toBe(false);
  });
});

describe('SpacingValue', () => {
  it.each(['0', '8px', '8px 16px', '1rem 2rem 3rem', '1px 2% 3em 4vh', '0 auto'])('accepts %s', (v) => {
    expect(ok(SpacingValue, v)).toBe(true);
  });
  it.each(['1px 2px 3px 4px 5px', '8px  16px', ' 8px', '8px ', '', '8px;', '8', '8px 12'])('rejects %j', (v) => {
    expect(ok(SpacingValue, v)).toBe(false);
  });
  it.each(['var(--space-3)', 'var(--space-2) var(--space-4)', '8px var(--space-3)', 'var(--space-1) 0 var(--space-5) auto'])(
    'accepts the theme tokens in %s',
    (v) => {
      expect(ok(SpacingValue, v)).toBe(true);
    },
  );
  it.each(['var(--space-9)', 'var(--font-body) 8px', 'var(--space-3) var(--x)', 'var(--space-3)var(--space-3)', 'var(--space-3);margin:0'])(
    'rejects the tokens in %j',
    (v) => {
      expect(ok(SpacingValue, v)).toBe(false);
    },
  );
});

describe('ColorValue', () => {
  it.each([
    '#fff',
    '#FFFFFF',
    '#ffffff80',
    'rgb(1,2,3)',
    'rgb(1, 2, 3)',
    'rgba(1, 2, 3, 0.5)',
    'rgba(1,2,3,.5)',
    'var(--color-primary-default)',
    'var(--color-primary-light-soft)',
    'var(--color-accent-extra)',
    'var(--color-sale-hover)',
    'var(--color-on-primary)',
    'var(--color-text)',
    'var(--color-bg)',
    'var(--color-surface)',
    'var(--color-muted)',
  ])('accepts %s', (v) => {
    expect(ok(ColorValue, v)).toBe(true);
  });
  it.each([
    'red',
    'url(x)',
    '#12',
    '#12345',
    '#ggg',
    'rgb(1,2)',
    'rgb(var(--x))',
    'var(--Color)',
    'var(--a;b)',
    'var(--color-A)',
    'var(--color-)',
    'var(--color-evil;x)',
    'var(--color-primary)',
    'var(--color-text-2)',
    'var(--color-primary-default;x)',
    'var(--font-body)',
    'var(--space-3)',
    '',
  ])(
    'rejects %j',
    (v) => {
      expect(ok(ColorValue, v)).toBe(false);
    },
  );
});

describe('NodeId', () => {
  it.each(['a_1-B', 'x', 'a'.repeat(64)])('accepts %s', (v) => {
    expect(ok(NodeId, v)).toBe(true);
  });
  it.each(['', 'a'.repeat(65), 'a b', 'a.b', 'a"b', "a'b", 'a/b'])('rejects %j', (v) => {
    expect(ok(NodeId, v)).toBe(false);
  });
});

describe('caps on digit runs and name length', () => {
  it('sizes: at most 6 integer digits and 4 fraction digits', () => {
    for (const v of ['999999px', '100000%', '0.1234rem', '123456.1234px']) expect(ok(SizeValue, v), v).toBe(true);
    for (const v of ['1234567px', '0.12345rem', `${'9'.repeat(40)}px`, `1.${'9'.repeat(40)}px`]) expect(ok(SizeValue, v), v).toBe(false);
  });
  it('spacing inherits the size caps', () => {
    expect(ok(SpacingValue, '999999px 0.1234px')).toBe(true);
    expect(ok(SpacingValue, `1px ${'9'.repeat(7)}px`)).toBe(false);
  });
  it('var(--color-<group>-<step>): group name at most 20 characters', () => {
    const name = (n: number) => `var(--color-${'a'.repeat(n)}-default)`;
    expect(ok(ColorValue, name(20))).toBe(true);
    expect(ok(ColorValue, name(21))).toBe(false);
  });
  it('colour channels: at most 3 integer digits and 4 fraction digits', () => {
    expect(ok(ColorValue, 'rgb(255, 255.1234, 0)')).toBe(true);
    expect(ok(ColorValue, 'rgba(255, 0, 0, 0.1234)')).toBe(true);
    for (const v of ['rgb(1000, 0, 0)', 'rgb(1.12345, 0, 0)', 'rgba(1, 2, 3, 0.12345)', `rgb(${'1'.repeat(40)}, 0, 0)`]) {
      expect(ok(ColorValue, v), v).toBe(false);
    }
  });
});

describe('limits', () => {
  it('exports the tree and css limits', () => {
    expect([MAX_DEPTH, MAX_NODES, MAX_CUSTOM_CSS]).toEqual([12, 600, 2000]);
  });
});
