import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, createMockData, toHistory, type DataStore } from './index';

const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-revisions-')), 'state.json');
const readState = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

const valid = (title: string) => ({
  content: [{ type: 'Text', props: { id: 'x', text: title } }],
  root: { props: { title } },
});

const newStore = async (d: DataStore, subdomain: string) =>
  d.stores.create('tenant-a', { name: 'N', subdomain, templateId: 'tpl-fashion' }, 'user-a');

const flags = async (d: DataStore, storeId: string, slug = 'home', locale = 'uk') =>
  (await d.pages.listRevisions('tenant-a', storeId, slug, locale)).map(
    (r) => `${r.number}${r.isDraft ? 'D' : ''}${r.isLive ? 'L' : ''}:${r.status}`,
  );

describe('page revisions', () => {
  it('number from 1 per page and locale', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-numbers');
    const r1 = await d.pages.getDraft('tenant-a', s.id, 'home', 'uk');
    expect(r1).toMatchObject({ number: 1, status: 'draft', source: 'template' });
    const r2 = await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('a'), 'editor', 'user-b');
    const r3 = await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('b'), 'agent_generated', 'user-b');
    expect([r2.number, r3.number]).toEqual([2, 3]);
    expect((await d.pages.saveDraft('tenant-a', s.id, 'delivery', 'uk', valid('c'), 'editor')).number).toBe(2);
    await d.locales.add('tenant-a', s.id, { locale: 'en' });
    expect((await d.pages.create('tenant-a', s.id, { slug: 'home', locale: 'en', title: 'Home' })).number).toBe(1);
  });

  it('lists newest first without data, with the draft and the live revision marked across publishes', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-list');
    expect(await flags(d, s.id)).toEqual(['1D:draft']);

    await d.publish.create('tenant-a', s.id, 'user-a');
    expect(await flags(d, s.id)).toEqual(['1DL:provision']);

    const r2 = await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('a'), 'editor', 'user-b');
    expect(await flags(d, s.id)).toEqual(['2D:draft', '1L:provision']);
    const [head] = await d.pages.listRevisions('tenant-a', s.id, 'home', 'uk');
    expect(head).toEqual({
      id: r2.id,
      number: 2,
      source: 'editor',
      status: 'draft',
      createdAt: r2.createdAt,
      createdBy: 'user-b',
      isDraft: true,
      isLive: false,
      versions: [],
    });

    const v2 = await d.publish.create('tenant-a', s.id, 'user-a');
    expect(v2.pages.find((p) => p.slug === 'home')?.revisionId).toBe(r2.id);
    expect(await flags(d, s.id)).toEqual(['2DL:provision', '1:provision']);

    const versions = await d.publish.list('tenant-a', s.id);
    await d.publish.rollback('tenant-a', s.id, versions[1]!.id, 'user-a');
    expect(await flags(d, s.id)).toEqual(['2D:provision', '1L:provision']);
  });

  it('is 404 for a page that does not exist and 403 for another tenant', async () => {
    const d = createMockData();
    await expect(d.pages.listRevisions('tenant-a', 'store-a', 'nope', 'uk')).rejects.toThrow(NotFoundError);
    await expect(d.pages.listRevisions('tenant-b', 'store-a', 'home', 'uk')).rejects.toThrow(ForbiddenError);
  });

  it('marks the seeded live revision of a page with a newer draft', async () => {
    const d = createMockData();
    const changed = (await d.pages.list('tenant-b', 'store-b1')).find((p) => p.status === 'changed')!;
    const revs = await d.pages.listRevisions('tenant-b', 'store-b1', changed.slug, changed.locale);
    expect(revs[0]).toMatchObject({ isDraft: true, isLive: false, status: 'draft' });
    expect(revs.filter((r) => r.isLive)).toHaveLength(1);
    expect(revs.map((r) => r.number)).toEqual(revs.map((_, i) => revs.length - i));
  });

  it('numbers revisions of an older state file by creation order and links its versions by data, stably', async () => {
    const statePath = tmpState();
    const d0 = createMockData({ statePath });
    const s = await newStore(d0, 'rev-old');
    await d0.publish.create('tenant-a', s.id, 'user-a');
    await d0.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('a'), 'editor', 'user-b');
    await d0.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('b'), 'editor', 'user-b');
    const raw = readState(statePath);
    for (const revs of Object.values<Record<string, unknown>[]>(raw.pages)) {
      for (const r of revs) {
        delete r.number;
        delete r.status;
      }
    }
    for (const v of Object.values<{ list: { pages: Record<string, unknown>[] }[] }>(raw.versions)) {
      for (const x of v.list) for (const p of x.pages) delete p.revisionId;
    }
    writeFileSync(statePath, JSON.stringify(raw));

    const d = createMockData({ statePath });
    const first = await d.pages.listRevisions('tenant-a', s.id, 'home', 'uk');
    expect(await flags(d, s.id)).toEqual(['3D:draft', '2:draft', '1L:provision']);
    expect(await d.pages.listRevisions('tenant-a', s.id, 'home', 'uk')).toEqual(first);
    expect((await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('c'), 'editor')).number).toBe(4);
  });

  it('gets a revision with its data only within the store and, given one, the page', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-get');
    const home = await d.pages.getDraft('tenant-a', s.id, 'home', 'uk');
    expect(await d.pages.getRevision('tenant-a', s.id, home.id)).toEqual(home);
    expect(await d.pages.getRevision('tenant-a', s.id, home.id, { slug: 'home', locale: 'uk' })).toEqual(home);
    await expect(d.pages.getRevision('tenant-a', s.id, home.id, { slug: 'delivery', locale: 'uk' })).rejects.toThrow(NotFoundError);
    await expect(d.pages.getRevision('tenant-a', s.id, home.id, { slug: 'home', locale: 'en' })).rejects.toThrow(NotFoundError);
    await expect(d.pages.getRevision('tenant-a', s.id, 'nope')).rejects.toThrow(NotFoundError);
    await expect(d.pages.getRevision('tenant-a', s.id, '__proto__')).rejects.toThrow(NotFoundError);
    const other = await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    await expect(d.pages.getRevision('tenant-a', s.id, other.id)).rejects.toThrow(NotFoundError);
    await expect(d.pages.getRevision('tenant-b', s.id, home.id)).rejects.toThrow(ForbiddenError);
  });
});

describe('restore a revision', () => {
  it('copies the data into revision n+1 based on it, touches the draft and publishes nothing', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-restore');
    const r1 = await d.pages.getDraft('tenant-a', s.id, 'home', 'uk');
    const r2 = await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('a'), 'editor', 'user-a');
    const before = await d.stores.get('tenant-a', s.id);

    const r3 = await d.pages.restoreRevision('tenant-a', s.id, r1.id, 'user-b', { basedOnId: r2.id });
    expect(r3).toMatchObject({ number: 3, source: 'restore', basedOnId: r1.id, status: 'draft', createdBy: 'user-b', data: r1.data });
    expect(await d.pages.getDraft('tenant-a', s.id, 'home', 'uk')).toEqual(r3);
    expect(await d.pages.getRevision('tenant-a', s.id, r2.id)).toEqual(r2);
    const store = await d.stores.get('tenant-a', s.id);
    expect(store).toMatchObject({ draftChangedAt: r3.createdAt, updatedBy: 'user-b' });
    expect(store.draftChangedAt >= before.draftChangedAt).toBe(true);
    expect(await d.publish.list('tenant-a', s.id)).toEqual([]);

    const [head] = await d.pages.listRevisions('tenant-a', s.id, 'home', 'uk');
    expect(head).toMatchObject({ number: 3, source: 'restore', basedOnId: r1.id, basedOnNumber: 1, isDraft: true });
  });

  it('restoring the live revision makes the page published again at its version', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-live');
    await d.publish.create('tenant-a', s.id, 'user-a');
    const live = await d.pages.getDraft('tenant-a', s.id, 'home', 'uk');
    await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('a'), 'editor', 'user-a');
    await d.publish.create('tenant-a', s.id, 'user-a');
    await d.publish.rollback('tenant-a', s.id, (await d.publish.list('tenant-a', s.id))[1]!.id, 'user-a');
    await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('b'), 'editor', 'user-a');
    const home = async () => (await d.pages.list('tenant-a', s.id)).find((p) => p.slug === 'home');
    expect(await home()).toMatchObject({ status: 'changed', version: 1 });

    const r = await d.pages.restoreRevision('tenant-a', s.id, live.id, 'user-a');
    expect(await home()).toMatchObject({ status: 'published', version: 1, updatedAt: r.createdAt });
    expect(await flags(d, s.id)).toEqual(['4D:draft', '3:draft', '2:provision', '1L:provision']);

    await d.publish.create('tenant-a', s.id, 'user-a');
    expect(await flags(d, s.id)).toEqual(['4DL:provision', '3:draft', '2:provision', '1:provision']);
    expect(await home()).toMatchObject({ status: 'published', version: 3 });
  });

  it('is a conflict when the page changed since basedOnId, and writes nothing', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-stale');
    const r1 = await d.pages.getDraft('tenant-a', s.id, 'home', 'uk');
    await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('a'), 'editor');
    await expect(d.pages.restoreRevision('tenant-a', s.id, r1.id, 'user-a', { basedOnId: r1.id })).rejects.toThrow(ConflictError);
    expect(await flags(d, s.id)).toEqual(['2D:draft', '1:draft']);
    expect((await d.runs.list('tenant-a', s.id)).filter((r) => r.kind === 'restore_revision')).toEqual([]);
  });

  it('is 404 for an unknown id or another page when given, 403 for another tenant', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-404');
    const about = await d.pages.getDraft('tenant-a', s.id, 'delivery', 'uk');
    const page = { slug: 'home', locale: 'uk' };
    await expect(d.pages.restoreRevision('tenant-a', s.id, about.id, 'user-a', { page })).rejects.toThrow(NotFoundError);
    await expect(d.pages.restoreRevision('tenant-a', s.id, 'nope', 'user-a')).rejects.toThrow(NotFoundError);
    const other = await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    await expect(d.pages.restoreRevision('tenant-a', s.id, other.id, 'user-a')).rejects.toThrow(NotFoundError);
    await expect(d.pages.restoreRevision('tenant-b', s.id, about.id, 'user-b')).rejects.toThrow(ForbiddenError);
    expect((await d.pages.listRevisions('tenant-a', s.id, 'delivery', 'uk')).map((r) => r.number)).toEqual([1]);
  });

  it('appends one done restore_revision run with the revision numbers', async () => {
    const d = createMockData();
    const s = await newStore(d, 'rev-run');
    const r1 = await d.pages.getDraft('tenant-a', s.id, 'home', 'uk');
    await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('a'), 'editor');
    const r3 = await d.pages.restoreRevision('tenant-a', s.id, r1.id, 'user-b');

    const [run] = await d.runs.list('tenant-a', s.id);
    expect(run).toMatchObject({
      kind: 'restore_revision',
      status: 'done',
      attempt: 1,
      revisionId: r3.id,
      revisionNumber: { from: 1, to: 3 },
      createdAt: r3.createdAt,
      createdBy: 'user-b',
      steps: [{ name: 'restore_revision', status: 'done', startedAt: r3.createdAt, finishedAt: r3.createdAt }],
    });
    const { runs } = toHistory(await d.runs.list('tenant-a', s.id), [], null);
    expect(runs[0]).toMatchObject({ kind: 'restore_revision', revisionNumber: { from: 1, to: 3 }, version: null, live: false });
  });
});
