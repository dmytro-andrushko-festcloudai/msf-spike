import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, createMockData, type DataStore } from './index';
import { bodyOf } from './layout';

const T = 'tenant-a';
const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-restore-page-')), 'state.json');
const valid = (title: string) => ({
  content: [{ type: 'RichText', props: { id: 'x', body: title } }],
  root: { props: { title } },
});

async function published(d: DataStore, subdomain = 'rp') {
  const s = await d.stores.create(T, { name: 'N', subdomain, templateId: 'tpl-fashion' }, 'user-a');
  await d.pages.saveDraft(T, s.id, 'delivery', 'uk', valid('About'), 'editor', 'user-a');
  await d.publish.create(T, s.id, 'user-a');
  return s.id;
}
const summary = async (d: DataStore, id: string, slug = 'delivery') =>
  (await d.pages.list(T, id)).find((p) => p.slug === slug);

describe('soft-deleted pages', () => {
  it('remove keeps the revisions but hides the page from the draft', async () => {
    const d = createMockData();
    const id = await published(d);
    const before = await d.pages.listRevisions(T, id, 'delivery', 'uk');
    await d.pages.remove(T, id, 'delivery', 'uk', 'user-b');
    await expect(d.pages.getDraft(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.pages.listRevisions(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.pages.saveDraft(T, id, 'delivery', 'uk', valid('x'), 'editor')).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.pages.getRevision(T, id, before[0]!.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await summary(d, id)).toMatchObject({ status: 'removed', title: 'About' });
  });

  it('restorePage creates revision n+1 from the live revision and the page is published again', async () => {
    const d = createMockData();
    const id = await published(d);
    const live = (await d.pages.listRevisions(T, id, 'delivery', 'uk')).find((r) => r.isLive)!;
    await d.pages.remove(T, id, 'delivery', 'uk', 'user-b');
    const rev = await d.pages.restorePage(T, id, 'delivery', 'uk', 'user-c');
    expect(rev).toMatchObject({ source: 'restore', basedOnId: live.id, number: live.number + 1, status: 'draft', createdBy: 'user-c' });
    expect(rev.data.root.props.title).toBe('About');
    expect(await summary(d, id)).toMatchObject({ status: 'published', updatedBy: 'user-c' });
    expect((await d.pages.getDraft(T, id, 'delivery', 'uk')).id).toBe(rev.id);
    const list = await d.pages.listRevisions(T, id, 'delivery', 'uk');
    expect(list[0]).toMatchObject({ id: rev.id, isDraft: true, basedOnNumber: live.number });
  });

  it('restores from the live revision, not from newer unpublished edits', async () => {
    const d = createMockData();
    const id = await published(d);
    await d.pages.saveDraft(T, id, 'delivery', 'uk', valid('Edited'), 'editor', 'user-a');
    await d.pages.remove(T, id, 'delivery', 'uk');
    const rev = await d.pages.restorePage(T, id, 'delivery', 'uk', 'user-a');
    expect(rev.data.root.props.title).toBe('About');
    expect(rev.number).toBe(4);
  });

  it('restorePage appends a done restore_revision run visible in the history and the runs', async () => {
    const d = createMockData();
    const id = await published(d);
    await d.pages.remove(T, id, 'delivery', 'uk');
    const rev = await d.pages.restorePage(T, id, 'delivery', 'uk', 'user-c');
    const run = (await d.runs.list(T, id)).find((r) => r.kind === 'restore_revision');
    expect(run).toMatchObject({ status: 'done', createdBy: 'user-c', revisionId: rev.id });
    expect(run?.revisionNumber?.to).toBe(rev.number);
    expect((await d.runs.list(T)).some((r) => r.id === run!.id)).toBe(true);
  });

  it('a page that is not deleted, unknown, or deleted but no longer live cannot be restored', async () => {
    const d = createMockData();
    const id = await published(d);
    await expect(d.pages.restorePage(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.pages.restorePage(T, id, 'nope', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    await d.pages.remove(T, id, 'delivery', 'uk');
    await d.publish.create(T, id);
    expect(await summary(d, id)).toBeUndefined();
    await expect(d.pages.restorePage(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.pages.getDraft(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('a draft-only page that is removed is not restorable', async () => {
    const d = createMockData();
    const id = await published(d);
    await d.pages.create(T, id, { slug: 'extra', locale: 'uk', title: 'E' });
    await d.pages.remove(T, id, 'extra', 'uk');
    await expect(d.pages.restorePage(T, id, 'extra', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('create with the slug of a deleted page keeps the history and numbers on, live or not', async () => {
    const d = createMockData();
    const id = await published(d);
    const old = await d.pages.listRevisions(T, id, 'delivery', 'uk');
    const live = old.find((r) => r.isLive)!;
    await d.pages.remove(T, id, 'delivery', 'uk');
    const again = await d.pages.create(T, id, { slug: 'delivery', locale: 'uk', title: 'Again' });
    expect(again.number).toBe(old[0]!.number + 1);
    const list = await d.pages.listRevisions(T, id, 'delivery', 'uk');
    expect(list).toHaveLength(old.length + 1);
    expect(list.find((r) => r.id === live.id)?.isLive).toBe(true);
    expect(await summary(d, id)).toMatchObject({ status: 'changed' });
    await expect(d.pages.restorePage(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);

    await d.pages.remove(T, id, 'delivery', 'uk');
    await d.publish.create(T, id);
    const third = await d.pages.create(T, id, { slug: 'delivery', locale: 'uk', title: 'Third' });
    expect(third.number).toBe(again.number + 1);
    expect(await summary(d, id)).toMatchObject({ status: 'new' });
  });

  it('restore copies the live snapshot data, so a normalised field still gives published', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const id = await published(d);
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    const key = Object.keys(state.pages).find((k: string) => k.includes(id) && k.includes('delivery'))!;
    const live = state.versions[id].list.find((v: { id: string }) => v.id === state.versions[id].currentId);
    const page = live.pages.find((p: { slug: string }) => p.slug === 'delivery');
    const rev = state.pages[key].find((r: { id: string }) => r.id === page.revisionId);
    rev.data = { ...rev.data, extra: 'dropped by validatePage' };
    writeFileSync(statePath, JSON.stringify(state));

    const d2 = createMockData({ statePath });
    await d2.pages.remove(T, id, 'delivery', 'uk');
    const restored = await d2.pages.restorePage(T, id, 'delivery', 'uk');
    // The version holds the page's own blocks; a draft arrives between the site's header and footer
    expect(bodyOf(restored.data)).toEqual(page.data);
    expect(restored.data).not.toHaveProperty('extra');
    expect(await summary(d2, id)).toMatchObject({ status: 'published' });
  });

  it('restore with a missing live revision records no revision numbers, and an old state file loads', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const id = await published(d);
    await d.pages.remove(T, id, 'delivery', 'uk');
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    const key = Object.keys(state.pages).find((k: string) => k.includes(id) && k.includes('delivery'))!;
    const liveId = state.versions[id].list
      .find((v: { id: string }) => v.id === state.versions[id].currentId)
      .pages.find((p: { slug: string }) => p.slug === 'delivery').revisionId;
    state.pages[key] = state.pages[key].filter((r: { id: string }) => r.id !== liveId);
    writeFileSync(statePath, JSON.stringify(state));

    const d2 = createMockData({ statePath });
    const rev = await d2.pages.restorePage(T, id, 'delivery', 'uk');
    expect(rev.basedOnId).toBeUndefined();
    const run = (await d2.runs.list(T, id)).find((r) => r.kind === 'restore_revision');
    expect(run?.revisionNumber).toBeUndefined();
    expect(await summary(d2, id)).toMatchObject({ status: 'published' });

    delete state.deletedPages;
    writeFileSync(statePath, JSON.stringify(state));
    const old = createMockData({ statePath });
    expect((await old.pages.getDraft(T, id, 'home', 'uk')).slug).toBe('home');
    await old.pages.remove(T, id, 'delivery', 'uk');
    await expect(old.pages.getDraft(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('a selective publish that leaves the deleted page out keeps it restorable', async () => {
    const d = createMockData();
    const id = await published(d);
    await d.pages.remove(T, id, 'delivery', 'uk');
    await d.publish.create(T, id, 'user-a', { pages: [{ slug: 'home', locale: 'uk' }] });
    expect(await summary(d, id)).toMatchObject({ status: 'removed' });
    await d.pages.restorePage(T, id, 'delivery', 'uk');
  });

  it('a removed page restored twice is a 404 the second time', async () => {
    const d = createMockData();
    const id = await published(d);
    await d.pages.remove(T, id, 'delivery', 'uk');
    await d.pages.restorePage(T, id, 'delivery', 'uk');
    await expect(d.pages.restorePage(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });

  it("isolates tenants and never resolves inherited keys", async () => {
    const d = createMockData();
    const id = await published(d);
    await d.pages.remove(T, id, 'delivery', 'uk');
    await expect(d.pages.restorePage('tenant-b', id, 'delivery', 'uk')).rejects.toBeInstanceOf(ForbiddenError);
    await expect(d.pages.restorePage(T, id, '__proto__', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.pages.restorePage(T, '__proto__', 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('the deletion mark survives a state file round trip', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const id = await published(d);
    await d.pages.remove(T, id, 'delivery', 'uk');
    const again = createMockData({ statePath });
    await expect(again.pages.getDraft(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    expect(JSON.parse(readFileSync(statePath, 'utf8')).deletedPages).toBeTypeOf('object');
    await again.pages.restorePage(T, id, 'delivery', 'uk');
    expect((await createMockData({ statePath }).pages.getDraft(T, id, 'delivery', 'uk')).source).toBe('restore');
  });

  it('removing the store removes the marks with it', async () => {
    const d = createMockData();
    const id = await published(d);
    await d.pages.remove(T, id, 'delivery', 'uk');
    await d.stores.remove(T, id);
    await expect(d.pages.restorePage(T, id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });
});
