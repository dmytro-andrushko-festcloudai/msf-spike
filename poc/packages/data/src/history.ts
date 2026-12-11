import { isDeepStrictEqual } from 'node:util';
import { profileOf, type PublishVersion, type RunKind, type RunRecord, type Store, type StoreSummary, type Tier } from './types';

export interface Run {
  id: string;
  kind: RunKind;
  status: RunRecord['status'];
  attempt: number;
  startedAt: string;
  finishedAt: string | null;
  by: string;
  version: string | null;
  fromVersion: string | null;
  tier: { from: Tier; to: Tier } | null;
  subdomain: { from: string; to: string } | null;
  /** A restore: the number of the revision copied and of the new one. */
  revisionNumber: { from: number; to: number } | null;
  /** Only the newest done run that put the live version in place. */
  live: boolean;
  steps: RunRecord['steps'];
}

export const formatVersion = (n: number) => `0.0.${n}`;

export function summarizeStore(
  store: Store,
  versions: { list: PublishVersion[]; currentId: string | null },
  runs: RunRecord[],
  pagesPending: boolean,
  homeChanged: boolean,
): StoreSummary {
  const live = versions.list.find((v) => v.id === versions.currentId) ?? null;
  const maxNumber = versions.list.reduce((m, v) => Math.max(m, v.number), 0);
  const themeChanged = !live || !isDeepStrictEqual(live.theme, store.theme);
  const settingsChanged = !live || !isDeepStrictEqual(live.settings, store.settings);
  const draftPending = pagesPending || themeChanged || settingsChanged || homeChanged;
  const migration = runs.find((r) => r.kind === 'migrate' && (r.status === 'pending' || r.status === 'running'));
  return {
    status: live ? 'published' : 'draft',
    publishedVersion: live ? formatVersion(live.number) : null,
    draftVersion: draftPending ? formatVersion(maxNumber + 1) : null,
    lastPublishedAt: live?.createdAt ?? null,
    updatedAt: store.updatedAt,
    updatedBy: store.updatedBy,
    serveType: store.serveType,
    tier: store.tier,
    profile: profileOf(store),
    migratingTo: migration?.tier?.to ?? null,
    themeChanged,
    settingsChanged,
    homeChanged,
  };
}

/** Runs keep the journal's order: newest first. */
export function toHistory(
  runs: RunRecord[],
  versions: PublishVersion[],
  currentId: string | null,
): { runs: Run[]; liveVersion: string | null } {
  const numberOf = new Map(versions.map((v) => [v.id, v.number]));
  const label = (id: string | undefined) => {
    const n = id === undefined ? undefined : numberOf.get(id);
    return n === undefined ? null : formatVersion(n);
  };
  const liveRun = currentId === null ? undefined : runs.find((r) => r.status === 'done' && r.versionId === currentId);
  return {
    runs: runs.map((r) => ({
      id: r.id,
      kind: r.kind,
      status: r.status,
      attempt: r.attempt,
      startedAt: r.createdAt,
      finishedAt: r.finishedAt ?? null,
      by: r.createdBy,
      version: label(r.versionId),
      fromVersion: label(r.fromVersionId),
      tier: r.tier ?? null,
      subdomain: r.subdomain ?? null,
      revisionNumber: r.revisionNumber ?? null,
      live: r === liveRun,
      steps: r.steps,
    })),
    liveVersion: label(currentId ?? undefined),
  };
}
