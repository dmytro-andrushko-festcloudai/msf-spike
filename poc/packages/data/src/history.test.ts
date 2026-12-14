import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, createJobs, createMockData, formatVersion, seedJobs, toHistory, type DataStore, type PublishVersion, type RunRecord } from './index';

const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-history-')), 'state.json');
const page = (title: string) => ({
  content: [{ type: 'RichText', props: { id: 'x', body: title } }],
  root: { props: { title } },
});
const tick = () => new Promise((r) => setTimeout(r, 5));
const historyOf = async (d: DataStore, tenantId: string, storeId: string) =>
  toHistory(
    await d.runs.list(tenantId, storeId),
    await d.publish.list(tenantId, storeId),
    await d.publish.current(tenantId, storeId),
  );

describe('versions and authors', () => {
  it('numbers versions per store and keeps the number through a rollback', async () => {
    const d = createMockData();
    const v4 = await d.publish.create('tenant-a', 'store-a', 'user-b');
    const v5 = await d.publish.create('tenant-a', 'store-a', 'user-b');
    expect([v4.number, v5.number]).toEqual([4, 5]);
    expect(v5.createdBy).toBe('user-b');
    await d.publish.rollback('tenant-a', 'store-a', v4.id, 'user-c');
    const v6 = await d.publish.create('tenant-a', 'store-a', 'user-b');
    expect(v6.number).toBe(6);
    expect(formatVersion(v6.number)).toBe('0.0.6');
  });

  it('records who changed the store and when, on every mutation', async () => {
    const d = createMockData();
    const before = (await d.stores.get('tenant-b', 'store-b1')).updatedAt;
    await tick();
    await d.pages.saveDraft('tenant-b', 'store-b1', 'home', 'uk', page('a'), 'editor', 'user-b');
    let s = await d.stores.get('tenant-b', 'store-b1');
    expect(s.updatedBy).toBe('user-b');
    expect(s.updatedAt > before).toBe(true);
    await d.pages.create('tenant-b', 'store-b1', { slug: 'x', locale: 'uk', title: 'X' }, 'user-c');
    expect((await d.stores.get('tenant-b', 'store-b1')).updatedBy).toBe('user-c');
    await d.pages.remove('tenant-b', 'store-b1', 'x', 'uk', 'user-d');
    expect((await d.stores.get('tenant-b', 'store-b1')).updatedBy).toBe('user-d');
    await d.publish.create('tenant-b', 'store-b1', 'user-e');
    s = await d.stores.get('tenant-b', 'store-b1');
    expect(s.updatedBy).toBe('user-e');
  });

  it('seeds a published store, one with a pending draft, one rolled back and one never published', async () => {
    const d = createMockData();
    expect((await d.stores.summaries('tenant-a'))['store-a']).toMatchObject({
      status: 'published',
      publishedVersion: '0.0.3',
      draftVersion: null,
      updatedBy: 'user-a',
    });
    const b = await d.stores.summaries('tenant-b');
    expect(b['store-b1']).toMatchObject({ publishedVersion: '0.0.4', draftVersion: '0.0.5', updatedBy: 'user-b' });
    expect(b['store-b2']).toMatchObject({ publishedVersion: '0.0.1', draftVersion: '0.0.3' });
    expect(b['store-b3']).toMatchObject({ status: 'draft', publishedVersion: null, draftVersion: '0.0.1' });
    expect(await d.domains.resolve('store-b3.localhost')).toBeNull();
  });

  it('seeds the provisioning run of each store, so the history starts with it', async () => {
    const d = createMockData();
    const b1 = await historyOf(d, 'tenant-b', 'store-b1');
    expect(b1.liveVersion).toBe('0.0.4');
    expect(b1.runs.map((r) => [r.kind, r.version, r.status, r.live])).toEqual([
      ['publish', '0.0.4', 'done', true],
      ['publish', '0.0.3', 'done', false],
      ['migrate', null, 'done', false],
      ['publish', '0.0.2', 'done', false],
      ['provision', '0.0.1', 'done', false],
    ]);
    expect(b1.runs.at(-1)?.steps.every((step) => step.startedAt && step.finishedAt)).toBe(true);
    const b2 = await historyOf(d, 'tenant-b', 'store-b2');
    expect(b2.runs.map((r) => [r.kind, r.version, r.fromVersion, r.live])).toEqual([
      ['rollback', '0.0.1', '0.0.2', true],
      ['publish', '0.0.2', null, false],
      ['provision', '0.0.1', null, false],
    ]);
    const b3 = await historyOf(d, 'tenant-b', 'store-b3');
    expect(b3).toMatchObject({ liveVersion: null, runs: [{ kind: 'provision', status: 'failed', version: null, live: false }] });
    expect(b3.runs[0]!.steps.map((step) => step.status)).toEqual(['done', 'done', 'failed', 'pending']);
    expect(b3.runs[0]!.steps[2]!.error).toBe('DNS не відповів вчасно'); // uk-input: seed data
    expect(await createJobs(d, { seed: seedJobs() }).list('tenant-a')).toHaveLength(1);
  });

  it('seeds store-b1 as dedicated through a migration between 0.0.2 and 0.0.3; the other stores are shared', async () => {
    const d = createMockData();
    const b1 = await historyOf(d, 'tenant-b', 'store-b1');
    const migrations = b1.runs.filter((r) => r.kind === 'migrate');
    expect(migrations).toHaveLength(1);
    const m = migrations[0]!;
    expect(m).toMatchObject({ id: 'seed-run-store-b1-migrate', status: 'done', by: 'user-b', tier: { from: 'shared', to: 'dedicated' } });
    expect(m.steps.map((s) => [s.name, s.status])).toEqual([
      ['prepare_pool', 'done'],
      ['switch_routing', 'done'],
      ['release_pool', 'done'],
    ]);
    const at = (v: string) => b1.runs.find((r) => r.kind === 'publish' && r.version === v)!.startedAt;
    expect(m.startedAt > at('0.0.2') && m.finishedAt! < at('0.0.3')).toBe(true);

    const b = await d.stores.summaries('tenant-b');
    expect(b['store-b1']).toMatchObject({ tier: 'dedicated', migratingTo: null });
    expect([b['store-b2']!.tier, b['store-b3']!.tier]).toEqual(['shared', 'shared']);
    expect((await d.stores.summaries('tenant-a'))['store-a']!.tier).toBe('shared');

    const job = (await createJobs(d, { seed: seedJobs() }).list('tenant-b')).find((j) => j.id === 'seed-job-store-b1-migrate');
    expect(job).toMatchObject({ kind: 'migrate', status: 'done', storeId: 'store-b1', createdBy: 'user-b' });
    expect(job!.steps.every((s) => s.status === 'done')).toBe(true);
  });

  it('retries the seeded failed job to a published store with its subdomain', async () => {
    const d = createMockData();
    const job = await createJobs(d, { seed: seedJobs() }).retry('tenant-b', 'seed-job-store-b3');
    expect(job.status).toBe('done');
    expect((await d.runs.list('tenant-b', 'store-b3')).map((r) => [r.attempt, r.status])).toEqual([
      [2, 'done'],
      [1, 'failed'],
    ]);
    expect(await d.domains.resolve('store-b3.localhost')).toEqual({ storeId: 'store-b3', tenantId: 'tenant-b' });
    expect((await d.stores.summaries('tenant-b'))['store-b3']).toMatchObject({ publishedVersion: '0.0.1' });
  });
});

describe('store summary', () => {
  it('shows the next version as a draft after a save and clears it after publish', async () => {
    const d = createMockData();
    await tick();
    await d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', page('a'), 'editor', 'user-b');
    expect((await d.stores.summaries('tenant-a'))['store-a']).toMatchObject({
      publishedVersion: '0.0.3',
      draftVersion: '0.0.4',
      updatedBy: 'user-b',
    });
    const v = await d.publish.create('tenant-a', 'store-a', 'user-b');
    expect((await d.stores.summaries('tenant-a'))['store-a']).toMatchObject({
      status: 'published',
      publishedVersion: '0.0.4',
      draftVersion: null,
      lastPublishedAt: v.createdAt,
    });
  });

  it('shows a pending draft after a rollback to an older version', async () => {
    const d = createMockData();
    const first = (await d.publish.list('tenant-a', 'store-a')).at(-1);
    await tick();
    await d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', page('a'), 'editor', 'user-b');
    await d.publish.create('tenant-a', 'store-a', 'user-b');
    await d.publish.rollback('tenant-a', 'store-a', first!.id, 'user-b');
    expect((await d.stores.summaries('tenant-a'))['store-a']).toMatchObject({
      publishedVersion: '0.0.1',
      draftVersion: '0.0.5',
    });
  });

  it('carries the store tier, with no migration in progress', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-b', { name: 'N', subdomain: 'tier-one', templateId: 'tpl-fashion', tier: 'dedicated' });
    const summaries = await d.stores.summaries('tenant-b');
    expect(summaries[s.id]).toMatchObject({ tier: 'dedicated', migratingTo: null });
    expect(summaries['store-b2']).toMatchObject({ tier: 'shared', migratingTo: null });
  });

  it('lists a never published store as a draft of 0.0.1', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-b', { name: 'N', subdomain: 'new-one', templateId: 'tpl-fashion' }, 'user-b');
    expect((await d.stores.summaries('tenant-b'))[s.id]).toMatchObject({
      status: 'draft',
      publishedVersion: null,
      draftVersion: '0.0.1',
      lastPublishedAt: null,
      updatedBy: 'user-b',
    });
  });

  it("returns only the tenant's stores", async () => {
    expect(Object.keys(await createMockData().stores.summaries('tenant-b')).sort()).toEqual(['site-b4', 'store-b1', 'store-b2', 'store-b3']);
  });
});

describe('run history', () => {
  const version = (id: string, number: number): PublishVersion => ({
    id,
    storeId: 's',
    number,
    createdAt: '',
    createdBy: 'u',
    pages: [],
    theme: DEFAULT_THEME,
    settings: { seo: { titleTemplate: '', description: '' } },
  });
  const run = (r: Partial<RunRecord>): RunRecord => ({
    id: 'r',
    tenantId: 't',
    storeId: 's',
    kind: 'publish',
    status: 'done',
    attempt: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'u',
    steps: [],
    ...r,
  });

  it('marks only the rollback live after publishing v1 and v2 and rolling back to v1', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-b', { name: 'N', subdomain: 'hist-roll', templateId: 'tpl-fashion' }, 'user-b');
    const v1 = await d.publish.create('tenant-b', s.id, 'user-b');
    await tick();
    await d.publish.create('tenant-b', s.id, 'user-c');
    await tick();
    await d.publish.rollback('tenant-b', s.id, v1.id, 'user-d');
    const h = await historyOf(d, 'tenant-b', s.id);
    expect(h.liveVersion).toBe('0.0.1');
    expect(h.runs.map((r) => [r.kind, r.version, r.fromVersion, r.by, r.live])).toEqual([
      ['rollback', '0.0.1', '0.0.2', 'user-d', true],
      ['publish', '0.0.2', null, 'user-c', false],
      ['publish', '0.0.1', null, 'user-b', false],
    ]);
  });

  it('maps a record to a run: start, end, author, attempt, tier and steps with their error', () => {
    const steps: RunRecord['steps'] = [
      { name: 'create_store', status: 'done', startedAt: 'a', finishedAt: 'b' },
      { name: 'assign_subdomain', status: 'failed', startedAt: 'b', finishedAt: 'c', error: 'boom' },
      { name: 'publish', status: 'pending' },
    ];
    const { runs, liveVersion } = toHistory(
      [run({ id: 'x', kind: 'provision', status: 'failed', attempt: 2, createdBy: 'user-b', finishedAt: 'c', steps })],
      [],
      null,
    );
    expect(liveVersion).toBeNull();
    expect(runs).toEqual([
      {
        id: 'x',
        kind: 'provision',
        status: 'failed',
        attempt: 2,
        startedAt: '2026-01-01T00:00:00.000Z',
        finishedAt: 'c',
        by: 'user-b',
        version: null,
        fromVersion: null,
        tier: null,
        subdomain: null,
        revisionNumber: null,
        live: false,
        steps,
      },
    ]);
  });

  it('passes a subdomain change through', () => {
    const subdomain = { from: '', to: 'shop' };
    const { runs } = toHistory([run({ kind: 'subdomain', status: 'done', subdomain })], [], null);
    expect(runs[0]).toMatchObject({ kind: 'subdomain', subdomain, tier: null });
  });

  it('passes a pending run and a tier change through', () => {
    const tier = { from: 'shared', to: 'dedicated' } as const;
    const { runs } = toHistory([run({ kind: 'migrate', status: 'pending', tier })], [], null);
    expect(runs[0]).toMatchObject({ kind: 'migrate', status: 'pending', tier, finishedAt: null, live: false });
  });

  it('formats versions as 0.0.N and leaves a run without a version not live', () => {
    const versions = [version('v3', 3), version('v1', 1)];
    const { runs, liveVersion } = toHistory(
      [run({ id: 'a', status: 'running' }), run({ id: 'b', versionId: 'v3', fromVersionId: 'v1', kind: 'rollback' })],
      versions,
      'v3',
    );
    expect(liveVersion).toBe('0.0.3');
    expect(runs.map((r) => [r.id, r.version, r.fromVersion, r.live])).toEqual([
      ['a', null, null, false],
      ['b', '0.0.3', '0.0.1', true],
    ]);
  });

  it('marks no run live when the current version has no done run', () => {
    const { runs, liveVersion } = toHistory([run({ versionId: 'v1', status: 'failed' })], [version('v1', 1)], 'v1');
    expect(liveVersion).toBe('0.0.1');
    expect(runs[0]!.live).toBe(false);
  });

  it('records a provisioning job attempt with its version, and a retry as a second attempt', async () => {
    const d = createMockData();
    const jobs = createJobs(d);
    const failed = await jobs.start('tenant-b', {
      name: 'N',
      subdomain: 'hist-two',
      templateId: 'tpl-fashion',
      failAt: 'assign_subdomain',
      createdBy: 'user-b',
    });
    await jobs.retry('tenant-b', failed.id);
    const { runs } = await historyOf(d, 'tenant-b', failed.storeId!);
    expect(runs.map((r) => [r.kind, r.attempt, r.status, r.version, r.live])).toEqual([
      ['provision', 2, 'done', '0.0.1', true],
      ['provision', 1, 'failed', null, false],
    ]);
    expect(runs[0]!.by).toBe('user-b');
    expect(runs[1]!.steps.map((s) => s.status)).toEqual(['done', 'done', 'failed', 'pending']);
  });
});

describe('state files without the new fields', () => {
  it('load with defaults', async () => {
    const p = tmpState();
    createMockData({ statePath: p });
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    for (const s of Object.values<Record<string, unknown>>(raw.stores)) {
      delete s.updatedAt;
      delete s.updatedBy;
      delete s.draftChangedAt;
      delete s.tier;
    }
    for (const v of Object.values<{ list: Record<string, unknown>[] }>(raw.versions)) {
      for (const x of v.list) {
        delete x.number;
        delete x.createdBy;
      }
    }
    writeFileSync(p, JSON.stringify(raw));

    const d = createMockData({ statePath: p });
    expect((await d.stores.summaries('tenant-a'))['store-a']).toMatchObject({
      publishedVersion: '0.0.3',
      updatedBy: 'system',
      tier: 'shared',
    });
    expect((await d.stores.get('tenant-a', 'store-a')).tier).toBe('shared');
    expect((await d.publish.create('tenant-a', 'store-a', 'user-b')).number).toBe(4);
  });

  it('persist the new fields', async () => {
    const p = tmpState();
    await createMockData({ statePath: p }).publish.create('tenant-a', 'store-a', 'user-b');
    expect((await createMockData({ statePath: p }).stores.summaries('tenant-a'))['store-a']).toMatchObject({
      publishedVersion: '0.0.4',
      updatedBy: 'user-b',
    });
  });

  it('loads jobs written before runs were timed', async () => {
    const p = tmpState();
    const d = createMockData({ statePath: p });
    const job = await createJobs(d, { statePath: p }).start('tenant-b', { name: 'N', subdomain: 'hist-four', templateId: 'tpl-fashion' });
    const file = `${p}.jobs.json`;
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    delete raw[job.id].job.createdAt;
    delete raw[job.id].job.createdBy;
    writeFileSync(file, JSON.stringify(raw));
    const loaded = await createJobs(d, { statePath: p }).get('tenant-b', job.id);
    expect(loaded.createdBy).toBe('system');
    expect(loaded.createdAt).toBe(job.steps[0]!.startedAt);
  });
});
