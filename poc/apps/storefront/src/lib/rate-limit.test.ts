import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit';

describe('createRateLimiter', () => {
  it('lets max hits through inside the window and refuses the next', () => {
    let t = 0;
    const limit = createRateLimiter(5, 600_000, () => t);
    const results = Array.from({ length: 7 }, () => limit.hit('a'));
    expect(results).toEqual([true, true, true, true, true, false, false]);
  });

  it('lets the key through again once the window has passed', () => {
    let t = 0;
    const limit = createRateLimiter(1, 600_000, () => t);
    expect(limit.hit('a')).toBe(true);
    t = 1000;
    expect(limit.hit('a')).toBe(false);
    t = 600_001;
    expect(limit.hit('a')).toBe(true);
  });

  it('keeps keys apart', () => {
    const limit = createRateLimiter(1, 1000, () => 0);
    expect(limit.hit('a')).toBe(true);
    expect(limit.hit('b')).toBe(true);
    expect(limit.hit('a')).toBe(false);
  });

  it('does not grow without bound', () => {
    const limit = createRateLimiter(1, 1_000_000, () => 0);
    for (let i = 0; i < 20_000; i++) limit.hit(`ip-${i}`);
    expect(limit.hit('ip-0')).toBe(true);
  });
});
