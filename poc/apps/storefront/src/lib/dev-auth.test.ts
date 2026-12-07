import { describe, expect, it } from 'vitest';
import { devUserIdFor, parseDevUserId } from './dev-auth';

describe('parseDevUserId', () => {
  it('accepts the known dev users', () => {
    for (const id of ['user-a', 'user-b', 'admin-platform']) expect(parseDevUserId(id)).toBe(id);
  });

  it('rejects anything else', () => {
    for (const v of ['', 'user-c', 'USER-A', ' user-a', 'user-a ', 'admin', undefined, null, 1, ['user-a'], { id: 'user-a' }]) {
      expect(parseDevUserId(v), JSON.stringify(v)).toBeNull();
    }
  });
});

describe('devUserIdFor', () => {
  it('returns the user outside production', () => {
    expect(devUserIdFor('development', 'user-a')).toBe('user-a');
    expect(devUserIdFor('test', 'admin-platform')).toBe('admin-platform');
    expect(devUserIdFor(undefined, 'user-b')).toBe('user-b');
  });

  it('is closed in production', () => {
    expect(devUserIdFor('production', 'user-a')).toBeNull();
  });

  it('returns null without a user or with an invalid one', () => {
    expect(devUserIdFor('development', undefined)).toBeNull();
    expect(devUserIdFor('development', 'nobody')).toBeNull();
    expect(devUserIdFor('development', ['user-a', 'user-b'])).toBeNull();
  });
});
