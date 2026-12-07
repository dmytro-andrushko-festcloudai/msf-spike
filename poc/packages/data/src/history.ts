import type { Job, StepName, StepStatus } from './jobs';
import type { PublishVersion, Store, StoreSummary } from './types';

export interface RunStep {
  name: StepName;
  status: StepStatus;
  startedAt?: string;
  finishedAt?: string;
}

export interface Run {
  id: string;
  kind: 'provision' | 'publish';
  startedAt: string;
  finishedAt: string | null;
  status: Job['status'];
  version: string | null;
  by: string;
  steps: RunStep[];
}

export const formatVersion = (n: number) => `0.0.${n}`;

export function summarizeStore(store: Store, versions: { list: PublishVersion[]; currentId: string | null }): StoreSummary {
  const live = versions.list.find((v) => v.id === versions.currentId) ?? null;
  const maxNumber = versions.list.reduce((m, v) => Math.max(m, v.number), 0);
  const draftPending = !live || store.draftChangedAt > live.createdAt;
  return {
    status: live ? 'published' : 'draft',
    publishedVersion: live ? formatVersion(live.number) : null,
    draftVersion: draftPending ? formatVersion(maxNumber + 1) : null,
    lastPublishedAt: live?.createdAt ?? null,
    updatedAt: store.updatedAt,
    updatedBy: store.updatedBy,
  };
}

/** Newest first. A version created by a provisioning job's publish step belongs to that job's run. */
export function buildHistory(storeId: string, versions: PublishVersion[], jobs: Job[]): Run[] {
  const byId = new Map(versions.map((v) => [v.id, v]));
  const ownJobs = jobs.filter((j) => j.storeId === storeId);
  const fromJobs = new Set(ownJobs.flatMap((j) => (j.versionId ? [j.versionId] : [])));

  const provisionRuns = ownJobs.map((j): Run => {
    const version = j.versionId ? byId.get(j.versionId) : undefined;
    return {
      id: j.id,
      kind: 'provision',
      startedAt: j.createdAt,
      finishedAt: j.finishedAt ?? null,
      status: j.status,
      version: version ? formatVersion(version.number) : null,
      by: j.createdBy,
      steps: j.steps.map(({ name, status, startedAt, finishedAt }) => ({ name, status, startedAt, finishedAt })),
    };
  });

  const publishRuns = versions
    .filter((v) => v.storeId === storeId && !fromJobs.has(v.id))
    .map(
      (v): Run => ({
        id: v.id,
        kind: 'publish',
        startedAt: v.createdAt,
        finishedAt: v.createdAt,
        status: 'done',
        version: formatVersion(v.number),
        by: v.createdBy,
        steps: [{ name: 'publish', status: 'done', startedAt: v.createdAt, finishedAt: v.createdAt }],
      }),
    );

  return [...provisionRuns, ...publishRuns].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
