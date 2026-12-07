import { describe, expect, it } from 'vitest';
import { normalizeHost } from './host';

describe('normalizeHost', () => {
  it('lowercases and strips the port', () => {
    expect(normalizeHost('STORE-A.localhost:3100')).toBe('store-a.localhost');
  });
  it('strips a trailing dot', () => {
    expect(normalizeHost('store-a.localhost.')).toBe('store-a.localhost');
    expect(normalizeHost('store-a.localhost.:3100')).toBe('store-a.localhost');
  });
  it('rejects empty and invalid hosts', () => {
    expect(normalizeHost('')).toBeNull();
    expect(normalizeHost(null)).toBeNull();
    expect(normalizeHost('bad host')).toBeNull();
    expect(normalizeHost('a/b.localhost')).toBeNull();
    expect(normalizeHost('.')).toBeNull();
    expect(normalizeHost('a..b')).toBeNull();
  });
});
