import { createJobs, createMockData, type DataStore, type JobsApi } from '@poc/data';

const g = globalThis as { __pocData?: DataStore; __pocJobs?: JobsApi };

export function getData(): DataStore {
  g.__pocData ??= createMockData({ statePath: process.env.DATA_STATE_PATH });
  return g.__pocData;
}

export function getJobs(): JobsApi {
  g.__pocJobs ??= createJobs(getData(), { statePath: process.env.DATA_STATE_PATH });
  return g.__pocJobs;
}
