import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError, createMockData, themeFromPrimary, type DataStore } from './index';
import { bodyOf } from './layout';

const T = 'tenant-a';
const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-sequences-')), 'state.json');
const valid = (title: string) => ({
  content: [{ type: 'Text', props: { id: 'x', text: title } }],
  root: { props: { title } },
});
const HOME = { slug: 'home', locale: 'uk' };
const slugs = (v: { pages: { slug: string; locale: string }[] }) => v.pages.map((p) => `${p.slug}/${p.locale}`).sort();

async function setup(statePath?: string) {
  const d = createMockData(statePath ? { statePath } : {});
  const s = await d.stores.create(T, { name: 'N', subdomain: 'seq', templateId: 'tpl-fashion' }, 'user-a');
  const v1 = await d.publish.create(T, s.id, 'user-a');
  return { d, s, v1 };
}
const save = (d: DataStore, id: string, slug: string, title: string, locale = 'uk') =>
  d.pages.saveDraft(T, id, slug, locale, valid(title), 'editor', 'user-a');
const titleOf = (v: { pages: { slug: string; locale: string; data: { root: { props: { title?: string } } } }[] }, slug: string, locale = 'uk') =>
  v.pages.find((p) => p.slug === slug && p.locale === locale)?.data.root.props.title;
const draftVersion = async (d: DataStore, id: string) => (await d.stores.summaries(T))[id]?.draftVersion;

describe('the draft summary after a selective publish', () => {
  it('keeps the draft version while a page is still changed and clears it when everything is published', async () => {
    const { d, s } = await setup();
    expect(await draftVersion(d, s.id)).toBeNull();
    await save(d, s.id, 'home', 'h');
    await save(d, s.id, 'delivery', 'a');
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(await draftVersion(d, s.id)).toBe('0.0.3');
    await d.publish.create(T, s.id, 'user-a');
    expect(await draftVersion(d, s.id)).toBeNull();
  });

  it('keeps it for a new or removed page left out, and for a theme left out', async () => {
    const statePath = tmpState();
    const { d, s } = await setup(statePath);
    await d.pages.create(T, s.id, { slug: 'promo', locale: 'uk', title: 'Promo' });
    expect(await draftVersion(d, s.id)).toBe('0.0.2');
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(await draftVersion(d, s.id)).toBe('0.0.3');
    await d.publish.create(T, s.id, 'user-a');
    await d.pages.remove(T, s.id, 'delivery', 'uk');
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(await draftVersion(d, s.id)).toBe('0.0.5');
    await d.publish.create(T, s.id, 'user-a');
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.stores[s.id].theme = themeFromPrimary('#123456');
    writeFileSync(statePath, JSON.stringify(raw));
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME], theme: false });
    expect(await draftVersion(d, s.id)).toBe('0.0.7');
  });
});

describe('rollback followed by a selective publish', () => {
  it('carries the pages of the rolled-back version, not of the newest one', async () => {
    const { d, s, v1 } = await setup();
    await save(d, s.id, 'delivery', 'newer about');
    await d.publish.create(T, s.id, 'user-a');
    await d.publish.rollback(T, s.id, v1.id, 'user-a');
    await save(d, s.id, 'home', 'h');
    const v3 = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(titleOf(v3, 'home')).toBe('h');
    expect(v3.pages.find((p) => p.slug === 'delivery')).toEqual(v1.pages.find((p) => p.slug === 'delivery'));
    expect(titleOf(v3, 'delivery')).not.toBe('newer about');
  });

  it('shows a page deleted from the draft as removed after a rollback to a version that has it, and restores it', async () => {
    const { d, s, v1 } = await setup();
    await d.pages.remove(T, s.id, 'delivery', 'uk');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect(slugs(v2)).not.toContain('delivery/uk');
    await d.publish.rollback(T, s.id, v1.id, 'user-a');
    const row = (await d.pages.list(T, s.id)).find((p) => p.slug === 'delivery');
    expect(row?.status).toBe('removed');
    const rev = await d.pages.restorePage(T, s.id, 'delivery', 'uk', 'user-a');
    expect(rev.source).toBe('restore');
    expect((await d.pages.list(T, s.id)).find((p) => p.slug === 'delivery')?.status).toBe('published');
  });
});

describe('revisions carried over several versions', () => {
  it('lists every version of a carried revision and restoring it works', async () => {
    const { d, s } = await setup();
    await save(d, s.id, 'home', 'h');
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    await save(d, s.id, 'delivery', 'a');
    await d.publish.create(T, s.id, 'user-a', { pages: [{ slug: 'delivery', locale: 'uk' }] });
    const list = await d.pages.listRevisions(T, s.id, 'home', 'uk');
    const carried = list.find((r) => r.versions.length === 2)!;
    expect(carried.versions).toEqual(['0.0.2', '0.0.3']);
    expect(carried.isLive).toBe(true);
    const restored = await d.pages.restoreRevision(T, s.id, carried.id, 'user-a');
    expect(restored.basedOnId).toBe(carried.id);
    const after = await d.pages.listRevisions(T, s.id, 'home', 'uk');
    expect(after.find((r) => r.id === carried.id)).toMatchObject({ versions: ['0.0.2', '0.0.3'], isLive: true });
    expect(after[0]).toMatchObject({ id: restored.id, isDraft: true, isLive: false, versions: [] });
  });
});

describe('two locales of one page', () => {
  it('publishes home/uk and carries home/en over', async () => {
    const { d, s } = await setup();
    await d.locales.add(T, s.id, { locale: 'en' });
    await d.pages.create(T, s.id, { slug: 'home', locale: 'en', title: 'Home' });
    await save(d, s.id, 'home', 'en v1', 'en');
    const v2 = await d.publish.create(T, s.id, 'user-a', { pages: [{ slug: 'home', locale: 'en' }] });
    expect(titleOf(v2, 'home', 'en')).toBe('en v1');
    await save(d, s.id, 'home', 'uk v2');
    await save(d, s.id, 'home', 'en v2', 'en');
    const v3 = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(titleOf(v3, 'home', 'uk')).toBe('uk v2');
    expect(titleOf(v3, 'home', 'en')).toBe('en v1');
    expect(slugs(v3).filter((k) => k.startsWith('home/'))).toEqual(['home/en', 'home/uk']);
    const rows = await d.pages.list(T, s.id);
    expect(rows.find((p) => p.slug === 'home' && p.locale === 'uk')?.status).toBe('published');
    expect(rows.find((p) => p.slug === 'home' && p.locale === 'en')?.status).toBe('changed');
  });
});

describe('a state file from before every new field', () => {
  it('loads with numbers, statuses, revision links and no deletion marks, and publishes on', async () => {
    const statePath = tmpState();
    const { s } = await setup(statePath);
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    delete raw.deletedPages;
    for (const revs of Object.values<Record<string, unknown>[]>(raw.pages)) {
      for (const r of revs) {
        delete r.number;
        delete r.status;
        delete r.basedOnId;
      }
    }
    for (const v of raw.versions[s.id].list) {
      delete v.basedOnId;
      for (const p of v.pages) delete p.revisionId;
    }
    writeFileSync(statePath, JSON.stringify(raw));
    const d = createMockData({ statePath });
    const revs = await d.pages.listRevisions(T, s.id, 'home', 'uk');
    expect(revs).toHaveLength(1);
    expect(revs[0]).toMatchObject({ number: 1, status: 'provision', isLive: true, versions: ['0.0.1'] });
    expect((await d.pages.list(T, s.id)).every((p) => p.status === 'published')).toBe(true);
    expect(await draftVersion(d, s.id)).toBeNull();
    await d.pages.remove(T, s.id, 'delivery', 'uk');
    await d.pages.restorePage(T, s.id, 'delivery', 'uk');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect(v2.pages.every((p) => p.revisionId !== undefined)).toBe(true);
  });
});

describe('restorePage on a state file from before soft delete', () => {
  it('restores a live page whose revision list the old remove dropped', async () => {
    const statePath = tmpState();
    const { s, v1 } = await setup(statePath);
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    const key = Object.keys(raw.pages).find((k) => k.includes(s.id) && k.includes('delivery'))!;
    delete raw.pages[key];
    delete raw.deletedPages;
    writeFileSync(statePath, JSON.stringify(raw));
    const d = createMockData({ statePath });
    expect((await d.pages.list(T, s.id)).find((p) => p.slug === 'delivery')?.status).toBe('removed');
    const rev = await d.pages.restorePage(T, s.id, 'delivery', 'uk', 'user-c');
    expect(rev).toMatchObject({ source: 'restore', number: 1, status: 'draft' });
    expect(bodyOf(rev.data)).toEqual(v1.pages.find((p) => p.slug === 'delivery')!.data);
    expect((await d.pages.list(T, s.id)).find((p) => p.slug === 'delivery')?.status).toBe('published');
    await expect(d.pages.restorePage(T, s.id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('keeps refusing a page that is not deleted and one that is not live', async () => {
    const { d, s } = await setup();
    await expect(d.pages.restorePage(T, s.id, 'delivery', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    await d.pages.create(T, s.id, { slug: 'promo', locale: 'uk', title: 'Promo' });
    await d.pages.remove(T, s.id, 'promo', 'uk');
    await expect(d.pages.restorePage(T, s.id, 'promo', 'uk')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('theme-only publish of a never published store', () => {
  it('is refused as nothing to publish and writes nothing', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const s = await d.stores.create(T, { name: 'N', subdomain: 'seq-theme', templateId: 'tpl-fashion' }, 'user-a');
    const before = readFileSync(statePath, 'utf8');
    await expect(d.publish.create(T, s.id, 'user-a', { pages: [], theme: true })).rejects.toThrow(
      new ValidationError('Nothing to publish'),
    );
    expect(readFileSync(statePath, 'utf8')).toBe(before);
    expect(await d.publish.list(T, s.id)).toEqual([]);
  });
});
