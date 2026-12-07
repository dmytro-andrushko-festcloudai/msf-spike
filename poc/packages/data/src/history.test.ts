import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEED_ACTOR } from './seed';
import { buildHistory, createJobs, createMockData, formatVersion } from './index';

const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-history-')), 'state.json');
const page = (title: string) => ({
  content: [{ type: 'RichText', props: { id: 'x', body: title } }],
  root: { props: { title } },
});
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('versions and authors', () => {
  it('numbers versions per store and keeps the number through a rollback', async () => {
    const d = createMockData();
    const v2 = await d.publish.create('tenant-b', 'store-b1', 'user-b');
    const v3 = await d.publish.create('tenant-b', 'store-b1', 'user-b');
    expect([v2.number, v3.number]).toEqual([2, 3]);
    expect(v3.createdBy).toBe('user-b');
    await d.publish.rollback('tenant-b', 'store-b1', v2.id, 'user-c');
    const v4 = await d.publish.create('tenant-b', 'store-b1', 'user-b');
    expect(v4.number).toBe(4);
    expect(formatVersion(v4.number)).toBe('0.0.4');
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

  it('seeds stores as published by the seed with no pending draft', async () => {
    const sum = (await createMockData().stores.summaries('tenant-b'))['store-b1'];
    expect(sum).toMatchObject({
      status: 'published',
      publishedVersion: '0.0.1',
      draftVersion: null,
      updatedBy: SEED_ACTOR,
    });
    expect(sum?.lastPublishedAt).toBeTruthy();
  });
});

describe('store summary', () => {
  it('shows the next version as a draft after a save and clears it after publish', async () => {
    const d = createMockData();
    await tick();
    await d.pages.saveDraft('tenant-b', 'store-b1', 'home', 'uk', page('a'), 'editor', 'user-b');
    expect((await d.stores.summaries('tenant-b'))['store-b1']).toMatchObject({
      publishedVersion: '0.0.1',
      draftVersion: '0.0.2',
      updatedBy: 'user-b',
    });
    const v = await d.publish.create('tenant-b', 'store-b1', 'user-b');
    expect((await d.stores.summaries('tenant-b'))['store-b1']).toMatchObject({
      status: 'published',
      publishedVersion: '0.0.2',
      draftVersion: null,
      lastPublishedAt: v.createdAt,
    });
  });

  it('shows a pending draft after a rollback to an older version', async () => {
    const d = createMockData();
    const [first] = await d.publish.list('tenant-b', 'store-b1');
    await tick();
    await d.pages.saveDraft('tenant-b', 'store-b1', 'home', 'uk', page('a'), 'editor', 'user-b');
    await d.publish.create('tenant-b', 'store-b1', 'user-b');
    await d.publish.rollback('tenant-b', 'store-b1', first!.id, 'user-b');
    expect((await d.stores.summaries('tenant-b'))['store-b1']).toMatchObject({
      publishedVersion: '0.0.1',
      draftVersion: '0.0.3',
    });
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
    expect(Object.keys(await createMockData().stores.summaries('tenant-b')).sort()).toEqual(['store-b1', 'store-b2']);
  });
});

describe('run history', () => {
  it('turns a provisioning job into a run with timed steps and its version', async () => {
    const d = createMockData();
    const job = await createJobs(d).start('tenant-b', {
      name: 'N',
      subdomain: 'hist-one',
      templateId: 'tpl-fashion',
      createdBy: 'user-b',
    });
    const [run, ...rest] = buildHistory(job.storeId!, await d.publish.list('tenant-b', job.storeId!), [job]);
    expect(rest).toEqual([]);
    expect(run).toMatchObject({ kind: 'provision', status: 'done', version: '0.0.1', by: 'user-b' });
    expect(run!.finishedAt).toBeTruthy();
    expect(run!.steps.map((s) => s.name)).toEqual(['create_store', 'clone_pages', 'assign_subdomain', 'publish']);
    for (const s of run!.steps) expect(s.finishedAt! >= s.startedAt!).toBe(true);
    expect((await d.stores.get('tenant-b', job.storeId!)).updatedBy).toBe('user-b');
  });

  it('keeps steps that never ran as pending and has no version for a failed run', async () => {
    const d = createMockData();
    const jobs = createJobs(d);
    const failed = await jobs.start('tenant-b', {
      name: 'N',
      subdomain: 'hist-two',
      templateId: 'tpl-fashion',
      failAt: 'assign_subdomain',
    });
    const [run] = buildHistory(failed.storeId!, [], [failed]);
    expect(run).toMatchObject({ status: 'failed', version: null });
    expect(run!.steps.map((s) => s.status)).toEqual(['done', 'done', 'failed', 'pending']);
    expect(run!.steps[3]!.startedAt).toBeUndefined();

    const retried = await jobs.retry('tenant-b', failed.id);
    const [after] = buildHistory(retried.storeId!, await d.publish.list('tenant-b', retried.storeId!), [retried]);
    expect(after).toMatchObject({ status: 'done', version: '0.0.1' });
    expect(after!.steps.every((s) => s.status === 'done')).toBe(true);
  });

  it('adds later publishes as single-step runs, newest first', async () => {
    const d = createMockData();
    const job = await createJobs(d).start('tenant-b', { name: 'N', subdomain: 'hist-three', templateId: 'tpl-fashion' });
    await tick();
    await d.publish.create('tenant-b', job.storeId!, 'user-c');
    const runs = buildHistory(job.storeId!, await d.publish.list('tenant-b', job.storeId!), [job]);
    expect(runs.map((r) => [r.kind, r.version])).toEqual([
      ['publish', '0.0.2'],
      ['provision', '0.0.1'],
    ]);
    expect(runs[0]).toMatchObject({ by: 'user-c', status: 'done', steps: [{ name: 'publish', status: 'done' }] });
  });

  it('ignores jobs of other stores', () => {
    expect(buildHistory('store-b1', [], [{ id: 'j', tenantId: 't', storeId: 'other', status: 'done', createdAt: '', createdBy: '', steps: [] }])).toEqual([]);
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
    }
    for (const v of Object.values<{ list: Record<string, unknown>[] }>(raw.versions)) {
      for (const x of v.list) {
        delete x.number;
        delete x.createdBy;
      }
    }
    writeFileSync(p, JSON.stringify(raw));

    const d = createMockData({ statePath: p });
    expect((await d.stores.summaries('tenant-b'))['store-b1']).toMatchObject({
      publishedVersion: '0.0.1',
      updatedBy: 'system',
    });
    expect((await d.publish.create('tenant-b', 'store-b1', 'user-b')).number).toBe(2);
  });

  it('persist the new fields', async () => {
    const p = tmpState();
    await createMockData({ statePath: p }).publish.create('tenant-b', 'store-b1', 'user-b');
    expect((await createMockData({ statePath: p }).stores.summaries('tenant-b'))['store-b1']).toMatchObject({
      publishedVersion: '0.0.2',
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
