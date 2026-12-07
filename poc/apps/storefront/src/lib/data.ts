import { createMockData, type DataStore } from '@poc/data';

const g = globalThis as { __pocData?: DataStore };

export function getData(): DataStore {
  g.__pocData ??= createMockData({ statePath: process.env.DATA_STATE_PATH });
  return g.__pocData;
}
