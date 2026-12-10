import { createJobs, createMockData, seedJobs, type DataStore, type JobsApi } from '@msf/data';
import { resolveStatePath } from './state-path';

const g = globalThis as { __pocData?: DataStore; __pocJobs?: JobsApi };

export function getData(): DataStore {
  g.__pocData ??= createMockData({ statePath: resolveStatePath() });
  return g.__pocData;
}

export function getJobs(): JobsApi {
  g.__pocJobs ??= createJobs(getData(), { statePath: resolveStatePath(), seed: seedJobs() });
  return g.__pocJobs;
}
