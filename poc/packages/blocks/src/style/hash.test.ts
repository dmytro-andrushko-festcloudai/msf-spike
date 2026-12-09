import { describe, expect, it } from 'vitest';
import { cyrb53, hashOf } from './hash';

describe('hashOf', () => {
  it('is stable: pinned outputs, cross-checked with an independent Python implementation', () => {
    expect(hashOf(['desktop', 'padding-top', '24px'])).toBe('a-8md44oikyk');
    expect(hashOf(['tablet', 'display', 'none'])).toBe('a-1hrqv2aoigv');
    expect(hashOf(['mobile', 'background-color', 'var(--color-primary)'])).toBe('a-qj0w05a8t1');
  });

  it('matches the reference cyrb53 value', () => {
    expect(cyrb53('a')).toBe(7929297801672961);
  });

  it('is deterministic and differs per input', () => {
    expect(hashOf(['a', 'b'])).toBe(hashOf(['a', 'b']));
    expect(hashOf(['a', 'b'])).not.toBe(hashOf(['b', 'a']));
    expect(hashOf(['ab', 'c'])).not.toBe(hashOf(['a', 'bc']));
  });

  it('starts with a- and uses only lowercase base36', () => {
    expect(hashOf(['x'])).toMatch(/^a-[0-9a-z]{1,11}$/);
  });

  it('has no collisions over 100 000 (breakpoint, property, value) tuples', () => {
    const seen = new Map<string, string>();
    const bps = ['desktop', 'tablet', 'mobile'];
    const props = ['padding-top', 'padding-left', 'margin-top', 'width', 'color', 'gap'];
    let n = 0;
    for (let i = 0; n < 100_000; i++) {
      for (const bp of bps) {
        for (const prop of props) {
          if (n >= 100_000) break;
          const value = `${i}${i % 2 ? 'px' : 'rem'}`;
          const key = `${bp}|${prop}|${value}`;
          const h = hashOf([bp, prop, value]);
          const prev = seen.get(h);
          expect(prev === undefined || prev === key).toBe(true);
          seen.set(h, key);
          n++;
        }
      }
    }
    expect(seen.size).toBe(100_000);
  });
});
