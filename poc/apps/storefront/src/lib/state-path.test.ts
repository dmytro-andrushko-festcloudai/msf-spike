import { describe, expect, it } from 'vitest';
import { resolveStatePath } from './state-path';

const env = (e: Record<string, string>) => e as NodeJS.ProcessEnv;

describe('resolveStatePath', () => {
  it('prefers DATA_STATE_PATH in every mode', () => {
    expect(resolveStatePath(env({ DATA_STATE_PATH: '/x/s.json', NODE_ENV: 'development' }), '/p/apps/storefront')).toBe('/x/s.json');
    expect(resolveStatePath(env({ DATA_STATE_PATH: '/x/s.json', NODE_ENV: 'production' }), '/p/apps/storefront')).toBe('/x/s.json');
  });

  it('defaults to poc/.data/state.json under next dev', () => {
    expect(resolveStatePath(env({ NODE_ENV: 'development' }), '/p/apps/storefront')).toBe('/p/.data/state.json');
  });

  it('stays in memory in production and in tests without a path', () => {
    expect(resolveStatePath(env({ NODE_ENV: 'production' }), '/p/apps/storefront')).toBeUndefined();
    expect(resolveStatePath(env({ NODE_ENV: 'test' }), '/p/apps/storefront')).toBeUndefined();
    expect(resolveStatePath(env({}), '/p/apps/storefront')).toBeUndefined();
  });

  it('treats an empty DATA_STATE_PATH as unset', () => {
    expect(resolveStatePath(env({ DATA_STATE_PATH: '', NODE_ENV: 'development' }), '/p/apps/storefront')).toBe('/p/.data/state.json');
  });
});
