import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, createMockData, themeFromPrimary, type DataStore } from './index';

const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-publish-')), 'state.json');

const valid = (title: string) => ({
  content: [{ type: 'RichText', props: { id: 'x', body: title } }],
  root: { props: { title } },
});

const T = 'tenant-a';
const HOME = { slug: 'home', locale: 'uk' };
const ABOUT = { slug: 'delivery', locale: 'uk' };
const PROMO = { slug: 'promo', locale: 'uk' };

const titleOf = (v: { pages: { slug: string; data: { root: { props: { title?: string } } } }[] }, slug: string) =>
  v.pages.find((p) => p.slug === slug)?.data.root.props.title;
const slugs = (v: { pages: { slug: string }[] }) => v.pages.map((p) => p.slug).sort();

async function setup(statePath?: string) {
  const d = createMockData(statePath ? { statePath } : {});
  const s = await d.stores.create(T, { name: 'N', subdomain: 'pub-sel', templateId: 'tpl-fashion' }, 'user-a');
  const v1 = await d.publish.create(T, s.id, 'user-a');
  return { d, s, v1 };
}
const save = (d: DataStore, id: string, slug: string, title: string) =>
  d.pages.saveDraft(T, id, slug, 'uk', valid(title), 'editor', 'user-a');

describe('selective publish', () => {
  it('without options publishes every draft and the theme, with no basedOnId on the first version', async () => {
    const { d, s, v1 } = await setup();
    expect(v1.basedOnId).toBeUndefined();
    expect(slugs(v1)).toEqual((await d.pages.list(T, s.id)).map((p) => p.slug).sort());
    await save(d, s.id, 'home', 'a');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect(titleOf(v2, 'home')).toBe('a');
    expect(v2.basedOnId).toBe(v1.id);
    expect(v2.theme).toEqual(v1.theme);
  });

  it('takes the chosen head and carries every other page over from the live version, counts adding up', async () => {
    const { d, s, v1 } = await setup();
    await save(d, s.id, 'home', 'new home');
    await save(d, s.id, 'delivery', 'new about');
    const v2 = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(v2.pages).toHaveLength(v1.pages.length);
    expect(new Set(v2.pages.map((p) => `${p.slug}/${p.locale}`)).size).toBe(v2.pages.length);
    expect(titleOf(v2, 'home')).toBe('new home');
    expect(v2.pages.find((p) => p.slug === 'delivery')).toEqual(v1.pages.find((p) => p.slug === 'delivery'));
    const list = await d.pages.list(T, s.id);
    expect(list.find((p) => p.slug === 'home')?.status).toBe('published');
    expect(list.find((p) => p.slug === 'delivery')?.status).toBe('changed');
  });

  it('keeps an unchosen new page a draft and out of the snapshot, and publishes a chosen one', async () => {
    const { d, s, v1 } = await setup();
    await d.pages.create(T, s.id, { slug: 'promo', locale: 'uk', title: 'Promo' });
    await save(d, s.id, 'home', 'h');
    const v2 = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(slugs(v2)).toEqual(slugs(v1));
    expect((await d.pages.list(T, s.id)).find((p) => p.slug === 'promo')?.status).toBe('new');
    const v3 = await d.publish.create(T, s.id, 'user-a', { pages: [PROMO] });
    expect(slugs(v3)).toEqual([...slugs(v1), 'promo'].sort());
  });

  it('drops a chosen removed page and keeps an unchosen one live', async () => {
    const { d, s } = await setup();
    await d.pages.remove(T, s.id, 'delivery', 'uk');
    await save(d, s.id, 'home', 'h');
    const kept = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(slugs(kept)).toContain('delivery');
    expect((await d.pages.list(T, s.id)).find((p) => p.slug === 'delivery')?.status).toBe('removed');
    const dropped = await d.publish.create(T, s.id, 'user-a', { pages: [ABOUT] });
    expect(slugs(dropped)).not.toContain('delivery');
    expect(dropped.pages).toHaveLength(kept.pages.length - 1);
  });

  it('marks provision only the revisions actually published', async () => {
    const { d, s } = await setup();
    const home = await save(d, s.id, 'home', 'h');
    const about = await save(d, s.id, 'delivery', 'a');
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect((await d.pages.getRevision(T, s.id, home.id)).status).toBe('provision');
    expect((await d.pages.getRevision(T, s.id, about.id)).status).toBe('draft');
  });

  it('takes the live theme when the theme is not chosen, the draft theme otherwise', async () => {
    const statePath = tmpState();
    const { d, s, v1 } = await setup(statePath);
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.stores[s.id].theme = themeFromPrimary('#000000');
    writeFileSync(statePath, JSON.stringify(raw));
    const same = await d.publish.create(T, s.id, 'user-a', { pages: [HOME], theme: false });
    expect(same.theme).toEqual(v1.theme);
    const noPages = await d.publish.create(T, s.id, 'user-a', { theme: false });
    expect(noPages.theme).toEqual(v1.theme);
    const changed = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(changed.theme).toEqual(themeFromPrimary('#000000'));
  });

  it('with nothing live and pages given publishes only those pages', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'N', subdomain: 'pub-first', templateId: 'tpl-fashion' }, 'user-a');
    await d.pages.create(T, s.id, { slug: 'promo', locale: 'uk', title: 'Promo' });
    const v = await d.publish.create(T, s.id, 'user-a', { pages: [PROMO], theme: false });
    expect(slugs(v)).toEqual(['promo']);
    expect(v.theme).toEqual((await d.stores.get(T, s.id)).theme);
  });

  it('rejects an unknown page, nothing to publish and an invalid chosen page, writing nothing', async () => {
    const statePath = tmpState();
    const { d, s } = await setup(statePath);
    const before = readFileSync(statePath, 'utf8');
    await expect(d.publish.create(T, s.id, 'u', { pages: [{ slug: 'nope', locale: 'uk' }] })).rejects.toBeInstanceOf(ValidationError);
    await expect(d.publish.create(T, s.id, 'u', { pages: [], theme: false, settings: false })).rejects.toThrow('Nothing to publish');
    expect(readFileSync(statePath, 'utf8')).toBe(before);
    await expect(d.publish.create(T, s.id, 'u', { pages: [{ slug: 'home', locale: 'en' }] })).rejects.toBeInstanceOf(ValidationError);
  });

  it('keeps numbering monotonic after a rollback and records the live version as basedOnId', async () => {
    const { d, s, v1 } = await setup();
    await save(d, s.id, 'home', 'a');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    await d.publish.rollback(T, s.id, v1.id, 'user-a');
    await save(d, s.id, 'home', 'b');
    const v3 = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect([v1.number, v2.number, v3.number]).toEqual([1, 2, 3]);
    expect(v3.basedOnId).toBe(v1.id);
  });
});

describe('themeChanged on the store summary', () => {
  it('is true only when the draft theme differs from the live version', async () => {
    const statePath = tmpState();
    const { d, s } = await setup(statePath);
    expect((await d.stores.summaries(T))[s.id]?.themeChanged).toBe(false);
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.stores[s.id].theme = themeFromPrimary('#111111');
    writeFileSync(statePath, JSON.stringify(raw));
    expect((await d.stores.summaries(T))[s.id]?.themeChanged).toBe(true);
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME], theme: false });
    expect((await d.stores.summaries(T))[s.id]?.themeChanged).toBe(true);
    await d.publish.create(T, s.id, 'user-a');
    expect((await d.stores.summaries(T))[s.id]?.themeChanged).toBe(false);
  });

  it('is true for a store that was never published', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'N', subdomain: 'pub-never', templateId: 'tpl-fashion' }, 'user-a');
    expect((await d.stores.summaries(T))[s.id]?.themeChanged).toBe(true);
  });
});

describe('publish.diff', () => {
  it('compares a version with the current one after two publishes and a rollback', async () => {
    const { d, s, v1 } = await setup();
    await d.pages.create(T, s.id, { slug: 'promo', locale: 'uk', title: 'Promo' });
    await d.pages.remove(T, s.id, 'delivery', 'uk');
    await save(d, s.id, 'home', 'new');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect(await d.publish.diff(T, s.id, v1.id)).toEqual({
      from: 2,
      to: 1,
      pages: [
        { slug: 'delivery', locale: 'uk', change: 'added' },
        { slug: 'home', locale: 'uk', change: 'changed' },
        { slug: 'promo', locale: 'uk', change: 'removed' },
      ],
      theme: 'same',
      settings: 'same',
    });
    expect(await d.publish.diff(T, s.id, v2.id)).toEqual({ from: 2, to: 2, pages: [], theme: 'same', settings: 'same' });
    await d.publish.rollback(T, s.id, v1.id, 'user-a');
    expect((await d.publish.diff(T, s.id, v2.id)).pages.map((p) => `${p.slug}:${p.change}`)).toEqual([
      'delivery:removed',
      'home:changed',
      'promo:added',
    ]);
  });

  it('reports a theme change', async () => {
    const statePath = tmpState();
    const { d, s, v1 } = await setup(statePath);
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.stores[s.id].theme = themeFromPrimary('#222222');
    writeFileSync(statePath, JSON.stringify(raw));
    await d.publish.create(T, s.id, 'user-a');
    expect((await d.publish.diff(T, s.id, v1.id)).theme).toBe('changed');
  });

  it('is 404 for an unknown version and 403 for another tenant', async () => {
    const { d, s, v1 } = await setup();
    await expect(d.publish.diff(T, s.id, 'nope')).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.publish.diff(T, 'nope', v1.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(d.publish.diff('tenant-b', s.id, v1.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('rollback to the current version', () => {
  it('is refused with a conflict and writes nothing', async () => {
    const statePath = tmpState();
    const { d, s, v1 } = await setup(statePath);
    const before = readFileSync(statePath, 'utf8');
    await expect(d.publish.rollback(T, s.id, v1.id)).rejects.toThrow(new ConflictError('Version is already live'));
    expect(readFileSync(statePath, 'utf8')).toBe(before);
  });
});

describe('revision versions', () => {
  it('lists the versions that used a revision, across publishes, carry-overs and a rollback', async () => {
    const { d, s, v1 } = await setup();
    const versionsOf = async (slug: string) =>
      (await d.pages.listRevisions(T, s.id, slug, 'uk')).map((r) => `${r.number}:${r.versions.join(',')}`);
    expect(await versionsOf('home')).toEqual(['1:0.0.1']);
    await save(d, s.id, 'home', 'a');
    expect(await versionsOf('home')).toEqual(['2:', '1:0.0.1']);
    await d.publish.create(T, s.id, 'user-a', { pages: [ABOUT] });
    expect(await versionsOf('home')).toEqual(['2:', '1:0.0.1,0.0.2']);
    await d.publish.create(T, s.id, 'user-a');
    expect(await versionsOf('home')).toEqual(['2:0.0.3', '1:0.0.1,0.0.2']);
    await d.publish.rollback(T, s.id, v1.id, 'user-a');
    expect(await versionsOf('home')).toEqual(['2:0.0.3', '1:0.0.1,0.0.2']);
  });

  it('keeps versions of an old state file without basedOnId and still lists them', async () => {
    const statePath = tmpState();
    const { s } = await setup(statePath);
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    for (const v of raw.versions[s.id].list) delete v.basedOnId;
    writeFileSync(statePath, JSON.stringify(raw));
    const d = createMockData({ statePath });
    expect((await d.publish.list(T, s.id))[0]).not.toHaveProperty('basedOnId');
    expect((await d.pages.listRevisions(T, s.id, 'home', 'uk'))[0]?.versions).toEqual(['0.0.1']);
  });
});
