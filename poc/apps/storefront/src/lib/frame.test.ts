import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAllowedParent } from './frame';

afterEach(() => vi.unstubAllEnvs());

describe('isAllowedParent', () => {
  it('accepts an origin from META4_ORIGIN', () => {
    vi.stubEnv('META4_ORIGIN', 'http://127.0.0.1:3101,https://meta4.example');
    expect(isAllowedParent('http://127.0.0.1:3101')).toBe(true);
    expect(isAllowedParent('https://meta4.example')).toBe(true);
  });

  it('rejects other origins, near misses and the opaque origin', () => {
    vi.stubEnv('META4_ORIGIN', 'http://127.0.0.1:3101');
    for (const o of ['http://127.0.0.1:3102', 'http://127.0.0.1:3101/', 'http://127.0.0.1', 'https://127.0.0.1:3101', 'null', '', '*']) {
      expect(isAllowedParent(o), o).toBe(false);
    }
  });

  it('checks against an explicit list when given one', () => {
    vi.stubEnv('META4_ORIGIN', 'http://127.0.0.1:3101');
    expect(isAllowedParent('https://other.example', ['https://other.example'])).toBe(true);
    expect(isAllowedParent('http://127.0.0.1:3101', ['https://other.example'])).toBe(false);
  });
});
