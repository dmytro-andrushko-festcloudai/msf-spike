import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, createMockData, seedJobs, seedState } from './index';

const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-runs-')), 'state.json');
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('run journal', () => {
  it('seeds store-b2 with provision, publish and rollback runs, newest first', async () => {
    const runs = await createMockData().runs.list('tenant-b', 'store-b2');
    expect(runs.map((r) => r.kind)).toEqual(['rollback', 'publish', 'provision']);
    const [rollback, publish, provision] = runs;
    expect(rollback).toMatchObject({
      status: 'done',
      versionId: 'store-b2-v1',
      fromVersionId: 'store-b2-v2',
      createdBy: 'user-b',
    });
    expect(publish).toMatchObject({ status: 'done', versionId: 'store-b2-v2', createdBy: 'user-b' });
    expect(provision).toMatchObject({
      id: 'seed-run-store-b2-1',
      status: 'done',
      jobId: 'seed-job-store-b2',
      versionId: 'store-b2-v1',
      attempt: 1,
    });
  });

  it('seeds store-b3 with one failed provision run', async () => {
    const runs = await createMockData().runs.list('tenant-b', 'store-b3');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ id: 'seed-run-store-b3-1', kind: 'provision', status: 'failed', attempt: 1 });
    expect(runs[0]!.versionId).toBeUndefined();
    expect(runs[0]!.steps.find((s) => s.status === 'failed')).toMatchObject({
      name: 'assign_subdomain',
      error: 'DNS не відповів вчасно', // uk-input: seed data
    });
  });

  it('seeded jobs name their run', () => {
    const now = Date.now();
    const state = seedState(now);
    for (const { job, runId } of seedJobs(now)) {
      expect(state.runs[runId]).toMatchObject({ kind: job.kind, jobId: job.id, storeId: job.storeId });
    }
  });

  it('a publish appends a done publish run with the version and the actor', async () => {
    const d = createMockData();
    const before = await d.runs.list('tenant-a', 'store-a');
    const v = await d.publish.create('tenant-a', 'store-a', 'user-a');
    const after = await d.runs.list('tenant-a', 'store-a');
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]).toMatchObject({
      tenantId: 'tenant-a',
      storeId: 'store-a',
      kind: 'publish',
      status: 'done',
      attempt: 1,
      versionId: v.id,
      createdBy: 'user-a',
      createdAt: v.createdAt,
      finishedAt: v.createdAt,
      steps: [{ name: 'publish', status: 'done', startedAt: v.createdAt, finishedAt: v.createdAt }],
    });
  });

  it('a rollback appends a rollback run from the replaced live version to the target', async () => {
    const d = createMockData();
    await tick();
    await d.publish.rollback('tenant-a', 'store-a', 'store-a-v1', 'user-x');
    const [run] = await d.runs.list('tenant-a', 'store-a');
    expect(run).toMatchObject({
      kind: 'rollback',
      status: 'done',
      versionId: 'store-a-v1',
      fromVersionId: 'store-a-v3',
      createdBy: 'user-x',
      steps: [{ name: 'publish', status: 'done' }],
    });
  });

  it('a publish inside a run sets the version on that run and appends nothing', async () => {
    const d = createMockData();
    const run = await d.runs.start('tenant-a', {
      storeId: 'store-a',
      kind: 'provision',
      attempt: 1,
      createdBy: 'user-a',
      steps: [{ name: 'publish', status: 'running' }],
    });
    expect(run.status).toBe('running');
    const count = (await d.runs.list('tenant-a', 'store-a')).length;
    const v = await d.publish.create('tenant-a', 'store-a', 'user-a', { inRun: run.id });
    const runs = await d.runs.list('tenant-a', 'store-a');
    expect(runs).toHaveLength(count);
    expect(runs.find((r) => r.id === run.id)?.versionId).toBe(v.id);
  });

  it('runs.list is newest first and forbidden for another tenant', async () => {
    const d = createMockData();
    await tick();
    const first = await d.runs.start('tenant-a', { storeId: 'store-a', kind: 'migrate', attempt: 1, createdBy: 'u', steps: [] });
    await tick();
    const second = await d.runs.start('tenant-a', { storeId: 'store-a', kind: 'migrate', attempt: 1, createdBy: 'u', steps: [] });
    const ids = (await d.runs.list('tenant-a', 'store-a')).map((r) => r.id);
    expect(ids.slice(0, 2)).toEqual([second.id, first.id]);
    await expect(d.runs.list('tenant-b', 'store-a')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("runs.list without a store returns every run of the tenant's stores, newest first", async () => {
    const runs = await createMockData().runs.list('tenant-b');
    expect(new Set(runs.map((r) => r.storeId))).toEqual(new Set(['site-b4', 'store-b1', 'store-b2', 'store-b3']));
    expect(runs.every((r) => r.tenantId === 'tenant-b')).toBe(true);
    const times = runs.map((r) => r.createdAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('runs.update merges the patch, rejects an unknown id and a foreign run', async () => {
    const d = createMockData();
    const run = await d.runs.start('tenant-a', {
      storeId: 'store-a',
      kind: 'migrate',
      attempt: 1,
      createdBy: 'u',
      steps: [{ name: 'prepare_pool', status: 'running' }],
    });
    const updated = await d.runs.update('tenant-a', run.id, {
      status: 'done',
      finishedAt: '2026-12-08T00:00:00.000Z',
      steps: [{ name: 'prepare_pool', status: 'done' }],
    });
    expect(updated).toMatchObject({ kind: 'migrate', status: 'done', steps: [{ name: 'prepare_pool', status: 'done' }] });
    await expect(d.runs.update('tenant-a', 'nope', { status: 'done' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.runs.update('tenant-a', '__proto__', { status: 'done' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.runs.update('tenant-b', run.id, { status: 'done' })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("runs.start and runs.update refuse another tenant's store", async () => {
    const d = createMockData();
    const input = { storeId: 'store-b1', kind: 'migrate' as const, attempt: 1, createdBy: 'u', steps: [] };
    await expect(d.runs.start('tenant-a', input)).rejects.toBeInstanceOf(ForbiddenError);
    const run = await d.runs.start('tenant-a', { ...input, storeId: undefined });
    await expect(d.runs.update('tenant-a', run.id, { storeId: 'store-b1' })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("stores.remove removes the store's runs", async () => {
    const p = tmpState();
    const d = createMockData({ statePath: p });
    await d.stores.remove('tenant-b', 'store-b2');
    const runs = Object.values<{ storeId?: string }>(JSON.parse(readFileSync(p, 'utf8')).runs);
    expect(runs.some((r) => r.storeId === 'store-b2')).toBe(false);
    expect(runs.some((r) => r.storeId === 'store-b1')).toBe(true);
  });

  it('a state file without runs loads with one publish run per version', async () => {
    const p = tmpState();
    const { runs: _, ...old } = seedState();
    writeFileSync(p, JSON.stringify(old));
    const d = createMockData({ statePath: p });
    const runs = await d.runs.list('tenant-a', 'store-a');
    expect(runs.map((r) => [r.kind, r.versionId, r.createdBy])).toEqual([
      ['publish', 'store-a-v3', 'user-a'],
      ['publish', 'store-a-v2', 'user-a'],
      ['publish', 'store-a-v1', 'user-a'],
    ]);
    expect(runs[2]!.createdAt).toBe(old.versions['store-a']!.list[0]!.createdAt);
    expect((await d.runs.list('tenant-a', 'store-a')).map((r) => r.id)).toEqual(runs.map((r) => r.id));
  });
});
