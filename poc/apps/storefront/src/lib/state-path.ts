import { resolve } from 'node:path';

export function resolveStatePath(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): string | undefined {
  if (env.DATA_STATE_PATH) return env.DATA_STATE_PATH;
  if (env.NODE_ENV !== 'development') return undefined;
  return resolve(cwd, '../../.data/state.json');
}
