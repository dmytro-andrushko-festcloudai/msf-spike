import type { State } from './seed';
import type { RunInput, RunKind, RunRecord, RunStepName } from './types';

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
  return instantRun(tenantId, storeId, kind, 'publish', createdBy, at, rest, id);
}

/** A static site turned dynamic: no job behind it, done at once. */
export function convertRun(tenantId: string, storeId: string, createdBy: string, at: string, id?: string): RunRecord {
  return instantRun(tenantId, storeId, 'convert', 'convert', createdBy, at, {}, id);
}

/** The site theme set; no job behind it, done at once. */
export function themeRun(tenantId: string, storeId: string, createdBy: string, at: string): RunRecord {
  return instantRun(tenantId, storeId, 'theme', 'theme', createdBy, at, {});
}

/** The site settings set; no job behind it, done at once. */
export function settingsRun(tenantId: string, storeId: string, createdBy: string, at: string): RunRecord {
  return instantRun(tenantId, storeId, 'settings', 'settings', createdBy, at, {});
}

/** A page revision copied into a new draft revision. */
export function restoreRun(
  tenantId: string,
  storeId: string,
  createdBy: string,
  at: string,
  rest: Pick<RunRecord, 'revisionId' | 'revisionNumber'>,
): RunRecord {
  return instantRun(tenantId, storeId, 'restore_revision', 'restore_revision', createdBy, at, rest);
}

function instantRun(
  tenantId: string,
  storeId: string,
  kind: RunKind,
  step: RunStepName,
  createdBy: string,
  at: string,
  rest: Pick<RunRecord, 'versionId' | 'fromVersionId' | 'revisionId' | 'revisionNumber'>,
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
    steps: [{ name: step, status: 'done', startedAt: at, finishedAt: at }],
  };
}

/** Newest first; runs created in the same millisecond keep the later one first. */
export const runsWhere = (state: State, keep: (r: RunRecord) => boolean): RunRecord[] =>
  Object.values(state.runs)
    .filter(keep)
    .reverse()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

export const runsOf = (state: State, storeId: string): RunRecord[] => runsWhere(state, (r) => r.storeId === storeId);
