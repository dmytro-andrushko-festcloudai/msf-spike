import type { State } from './seed';
import type { RunInput, RunRecord } from './types';

export function newRun(tenantId: string, input: RunInput, at = new Date().toISOString()): RunRecord {
  return { status: 'running', ...input, id: crypto.randomUUID(), tenantId, createdAt: at };
}

/** A finished one-step run: a publish or a rollback, which take no time of their own. */
export function publishRun(
  tenantId: string,
  storeId: string,
  kind: 'publish' | 'rollback',
  createdBy: string,
  at: string,
  rest: Pick<RunRecord, 'versionId' | 'fromVersionId'>,
  id: string = crypto.randomUUID(),
): RunRecord {
  return {
    id,
    tenantId,
    storeId,
    kind,
    status: 'done',
    attempt: 1,
    ...rest,
    createdAt: at,
    createdBy,
    finishedAt: at,
    steps: [{ name: 'publish', status: 'done', startedAt: at, finishedAt: at }],
  };
}

/** Newest first; runs created in the same millisecond keep the later one first. */
export const runsWhere = (state: State, keep: (r: RunRecord) => boolean): RunRecord[] =>
  Object.values(state.runs)
    .filter(keep)
    .reverse()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

export const runsOf = (state: State, storeId: string): RunRecord[] => runsWhere(state, (r) => r.storeId === storeId);
