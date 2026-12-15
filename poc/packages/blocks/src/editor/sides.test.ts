import { describe, expect, it } from 'vitest';
import { SpacingValue } from '@msf/block-schema';
import { joinSides, splitSides } from './sides';

describe('splitSides', () => {
  it('reads one to four values the way CSS does: top, right, bottom, left', () => {
    expect(splitSides('16px')).toEqual(['16px', '16px', '16px', '16px']);
    expect(splitSides('1px 2px')).toEqual(['1px', '2px', '1px', '2px']);
    expect(splitSides('1px 2px 3px')).toEqual(['1px', '2px', '3px', '2px']);
    expect(splitSides('1px 2px 3px 4px')).toEqual(['1px', '2px', '3px', '4px']);
  });

  it('keeps the ready steps as they are', () => {
    expect(splitSides('var(--space-1) 0 var(--space-3)')).toEqual(['var(--space-1)', '0', 'var(--space-3)', '0']);
  });

  it('gives nothing for a value that is not spacing', () => {
    for (const value of [undefined, null, '', 12, '1px 2px 3px 4px 5px', '1px  2px']) expect(splitSides(value), String(value)).toBeUndefined();
  });
});

describe('joinSides', () => {
  it('writes the shortest form that means the same', () => {
    expect(joinSides(['8px', '8px', '8px', '8px'])).toBe('8px');
    expect(joinSides(['8px', '16px', '8px', '16px'])).toBe('8px 16px');
    expect(joinSides(['8px', '16px', '24px', '16px'])).toBe('8px 16px 24px');
    expect(joinSides(['8px', '16px', '24px', '4px'])).toBe('8px 16px 24px 4px');
  });

  it('gives back what was read', () => {
    for (const value of ['16px', '1px 2px', '1px 2px 3px', '1px 2px 3px 4px', 'var(--space-2) 0']) expect(joinSides(splitSides(value)!), value).toBe(value);
  });

  it('writes only values the page accepts', () => {
    const sides = ['var(--space-1)', '0', 'var(--space-6)', '12px'] as const;
    expect(SpacingValue.safeParse(joinSides([...sides])).success).toBe(true);
  });
});
