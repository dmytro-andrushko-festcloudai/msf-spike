// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_RECENT, addRecent, parseRecent, readRecent, recordRecent } from './recent';

describe('parseRecent', () => {
  it('reads a list of ids, newest first', () => {
    expect(parseRecent('["b","a"]')).toEqual(['b', 'a']);
  });

  it.each([null, '', 'not json', '{}', '"a"', '42', 'null'])('gives an empty list for %s', (raw) => {
    expect(parseRecent(raw)).toEqual([]);
  });

  it('drops what is not a plain id and repeated ids', () => {
    expect(parseRecent(JSON.stringify(['a', 1, null, '', 'a', { x: 1 }, 'b', 'x'.repeat(201)]))).toEqual(['a', 'b']);
  });

  it(`keeps at most ${MAX_RECENT} ids, however many are stored`, () => {
    const many = Array.from({ length: 10_000 }, (_, i) => `p${i}`);
    expect(parseRecent(JSON.stringify(many))).toHaveLength(MAX_RECENT);
  });
});

describe('addRecent', () => {
  it('puts the product first and moves it up when it was seen before', () => {
    expect(addRecent(['b', 'a'], 'c')).toEqual(['c', 'b', 'a']);
    expect(addRecent(['b', 'a', 'c'], 'c')).toEqual(['c', 'b', 'a']);
  });

  it('forgets the oldest when the list is full', () => {
    const full = Array.from({ length: MAX_RECENT }, (_, i) => `p${i}`);
    const next = addRecent(full, 'new');
    expect(next).toHaveLength(MAX_RECENT);
    expect(next[0]).toBe('new');
    expect(next).not.toContain(`p${MAX_RECENT - 1}`);
  });

  it('does not take an id that is not a plain id', () => {
    expect(addRecent(['a'], '')).toEqual(['a']);
    expect(addRecent(['a'], 'x'.repeat(201))).toEqual(['a']);
  });
});

describe('the stored list', () => {
  beforeEach(() => window.localStorage.clear());

  it('is empty at first, and keeps what was recorded', () => {
    expect(readRecent()).toEqual([]);
    recordRecent('a');
    recordRecent('b');
    recordRecent('a');
    expect(readRecent()).toEqual(['a', 'b']);
  });

  it('reads a tampered value as an empty list and records over it', () => {
    window.localStorage.setItem('msf:recent', '{"x":1}');
    expect(readRecent()).toEqual([]);
    recordRecent('a');
    expect(readRecent()).toEqual(['a']);
  });
});
