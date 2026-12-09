import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError, createMockData, parseSettingsPatch } from './index';

const T = 'tenant-a';
const HOME = { slug: 'home', locale: 'uk' };
const DEFAULT = { seo: { titleTemplate: '', description: '' } };
const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-settings-')), 'state.json');
const seo = (s: Record<string, unknown>) => ({ seo: s });

describe('parseSettingsPatch', () => {
  const ok: [string, unknown, unknown][] = [
    ['both fields, trimmed', seo({ titleTemplate: '  %page_title% | Shop ', description: ' Hi ' }), { seo: { titleTemplate: '%page_title% | Shop', description: 'Hi' } }],
    ['only one field', seo({ description: 'x' }), { seo: { description: 'x' } }],
    ['explicit empty clears', seo({ titleTemplate: '' }), { seo: { titleTemplate: '' } }],
    ['template without a placeholder', seo({ titleTemplate: 'Shop' }), { seo: { titleTemplate: 'Shop' } }],
    ['a lone percent sign', seo({ titleTemplate: '100% %page_title%' }), { seo: { titleTemplate: '100% %page_title%' } }],
    ['HTML stays text', seo({ description: '<b>x</b> & y' }), { seo: { description: '<b>x</b> & y' } }],
    ['120 chars', seo({ titleTemplate: 'a'.repeat(120) }), { seo: { titleTemplate: 'a'.repeat(120) } }],
    ['320 chars', seo({ description: 'a'.repeat(320) }), { seo: { description: 'a'.repeat(320) } }],
  ];
  it.each(ok)('accepts %s', (_n, input, value) => {
    expect(parseSettingsPatch(input)).toEqual({ ok: true, value });
  });

  const bad: [string, unknown, string][] = [
    ['titleTemplate too long', seo({ titleTemplate: 'a'.repeat(121) }), 'titleTemplate'],
    ['description too long', seo({ description: 'a'.repeat(321) }), 'description'],
    ['two page_title placeholders', seo({ titleTemplate: '%page_title% %page_title%' }), '%page_title%'],
    ['an unknown placeholder', seo({ titleTemplate: '%site% | %page_title%' }), '%site%'],
    ['a newline in the template', seo({ titleTemplate: 'a\nb' }), 'titleTemplate'],
    ['a control character', seo({ titleTemplate: 'a\u0007b' }), 'titleTemplate'],
    ['a newline in the description', seo({ description: 'a\r\nb' }), 'description'],
    ['a non-string', seo({ description: 5 }), 'description'],
    ['an unknown seo key', seo({ keywords: 'x' }), 'keywords'],
    ['an unknown settings key', { seo: {}, analytics: {} }, 'analytics'],
    ['seo not an object', { seo: 'x' }, 'seo'],
    ['not an object', null, 'settings'],
    ['an array', [], 'settings'],
  ];
  it.each(bad)('rejects %s', (_n, input, mention) => {
    const r = parseSettingsPatch(input);
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toContain(mention);
  });
});

describe('stores.updateSettings', () => {
  it('defaults to empty, merges per field, clears on an empty string and bumps updatedAt', async () => {
    const d = createMockData();
    const before = await d.stores.get('tenant-b', 'store-b1');
    expect(before.settings).toEqual(DEFAULT);
    const a = await d.stores.updateSettings('tenant-b', 'store-b1', seo({ titleTemplate: '%page_title% | B', description: 'D' }), 'user-b');
    expect(a.settings).toEqual({ seo: { titleTemplate: '%page_title% | B', description: 'D' } });
    expect(a.updatedAt > before.updatedAt).toBe(true);
    expect(a.updatedBy).toBe('user-b');
    const b = await d.stores.updateSettings('tenant-b', 'store-b1', seo({ description: 'E' }), 'user-b');
    expect(b.settings.seo).toEqual({ titleTemplate: '%page_title% | B', description: 'E' });
    const c = await d.stores.updateSettings('tenant-b', 'store-b1', seo({ titleTemplate: '' }), 'user-b');
    expect(c.settings.seo).toEqual({ titleTemplate: '', description: 'E' });
  });

  it('writes a done settings run with one settings step', async () => {
    const d = createMockData();
    await d.stores.updateSettings('tenant-b', 'store-b1', seo({ description: 'D' }), 'user-b');
    const runs = (await d.runs.list('tenant-b', 'store-b1')).filter((r) => r.kind === 'settings');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'done', createdBy: 'user-b', steps: [{ name: 'settings', status: 'done' }] });
  });

  it('changes nothing and writes no run when invalid, empty, for another tenant, a template or an unknown store', async () => {
    const d = createMockData();
    const before = await d.stores.get('tenant-b', 'store-b1');
    for (const bad of [seo({ titleTemplate: '%x%' }), seo({}), {}, null, seo({ description: 'ok', keywords: 'x' })]) {
      await expect(d.stores.updateSettings('tenant-b', 'store-b1', bad as never)).rejects.toThrow(ValidationError);
    }
    await expect(d.stores.updateSettings('tenant-a', 'store-b1', seo({ description: 'x' }))).rejects.toThrow(ForbiddenError);
    await expect(d.stores.updateSettings('tenant-b', 'tpl-business', seo({ description: 'x' }))).rejects.toThrow(ForbiddenError);
    await expect(d.stores.updateSettings('tenant-b', 'nope', seo({ description: 'x' }))).rejects.toThrow(NotFoundError);
    expect(await d.stores.get('tenant-b', 'store-b1')).toEqual(before);
    expect((await d.runs.list('tenant-b', 'store-b1')).filter((r) => r.kind === 'settings')).toEqual([]);
  });

  it('keeps the live version settings until a publish', async () => {
    const d = createMockData();
    const liveId = (await d.publish.current('tenant-b', 'store-b1'))!;
    await d.stores.updateSettings('tenant-b', 'store-b1', seo({ description: 'D' }));
    expect((await d.publish.list('tenant-b', 'store-b1')).find((v) => v.id === liveId)!.settings).toEqual(DEFAULT);
  });
});

describe('settings and templates', () => {
  it('a store created from a template copies its settings', async () => {
    const statePath = tmpState();
    createMockData({ statePath });
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.stores['tpl-fashion'].settings = seo({ titleTemplate: '%page_title% - Tpl', description: 'T' });
    writeFileSync(statePath, JSON.stringify(raw));
    const d = createMockData({ statePath });
    const s = await d.stores.create(T, { name: 'N', subdomain: 'set-tpl', templateId: 'tpl-fashion' }, 'user-a');
    expect(s.settings).toEqual(seo({ titleTemplate: '%page_title% - Tpl', description: 'T' }));
    await d.stores.updateSettings(T, s.id, seo({ description: 'changed' }), 'user-a');
    expect((await d.stores.listTemplates()).find((t) => t.id === 'tpl-fashion')?.settings.seo.description).toBe('T');
  });

  it('a store from a template without settings starts with the default', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'N', subdomain: 'set-new', templateId: 'tpl-empty' }, 'user-a');
    expect(s.settings).toEqual(DEFAULT);
  });
});

describe('legacy state', () => {
  it('stores and versions without settings read as the default', async () => {
    const statePath = tmpState();
    createMockData({ statePath });
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    for (const s of Object.values<Record<string, unknown>>(raw.stores)) delete s.settings;
    for (const v of Object.values<{ list: Record<string, unknown>[] }>(raw.versions)) for (const x of v.list) delete x.settings;
    writeFileSync(statePath, JSON.stringify(raw));
    const d = createMockData({ statePath });
    expect((await d.stores.get('tenant-a', 'store-a')).settings).toEqual(DEFAULT);
    const versions = await d.publish.list('tenant-a', 'store-a');
    expect(versions.length).toBeGreaterThan(0);
    for (const v of versions) expect(v.settings).toEqual(DEFAULT);
    expect((await d.pages.getPublished('store-a', 'home', 'uk'))?.settings).toEqual(DEFAULT);
  });
});

describe('publishing settings', () => {
  const setup = async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'N', subdomain: 'set-pub', templateId: 'tpl-fashion' }, 'user-a');
    const v1 = await d.publish.create(T, s.id, 'user-a');
    return { d, s, v1 };
  };
  const NEW = { titleTemplate: '%page_title% | N', description: 'D' };

  it('a version carries a copy of the settings, and getPublished returns them next to the theme', async () => {
    const { d, s, v1 } = await setup();
    expect(v1.settings).toEqual(DEFAULT);
    await d.stores.updateSettings(T, s.id, seo(NEW), 'user-a');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect(v2.settings).toEqual(seo(NEW));
    expect(v1.settings).toEqual(DEFAULT);
    const pub = await d.pages.getPublished(s.id, 'home', 'uk');
    expect(pub?.settings).toEqual(seo(NEW));
    expect(pub?.theme).toEqual(v2.theme);
  });

  it('settings: false keeps the live settings while pages go live, absent publishes the draft settings', async () => {
    const { d, s, v1 } = await setup();
    await d.stores.updateSettings(T, s.id, seo(NEW), 'user-a');
    await d.pages.saveDraft(T, s.id, 'home', 'uk', { content: [{ type: 'RichText', props: { id: 'x', body: 'z' } }], root: { props: { title: 'z' } } }, 'editor', 'user-a');
    const kept = await d.publish.create(T, s.id, 'user-a', { pages: [HOME], settings: false });
    expect(kept.settings).toEqual(v1.settings);
    expect(kept.pages.find((p) => p.slug === 'home')?.data.root.props.title).toBe('z');
    const noPages = await d.publish.create(T, s.id, 'user-a', { settings: false });
    expect(noPages.settings).toEqual(DEFAULT);
    const goes = await d.publish.create(T, s.id, 'user-a', { pages: [HOME] });
    expect(goes.settings).toEqual(seo(NEW));
  });

  it('settings: true alone publishes only the settings', async () => {
    const { d, s } = await setup();
    await d.stores.updateSettings(T, s.id, seo(NEW), 'user-a');
    const v = await d.publish.create(T, s.id, 'user-a', { pages: [], theme: false, settings: true });
    expect(v.settings).toEqual(seo(NEW));
  });

  it('nothing to publish needs no pages, theme false and settings false', async () => {
    const { d, s } = await setup();
    await expect(d.publish.create(T, s.id, 'u', { pages: [], theme: false, settings: false })).rejects.toThrow('Nothing to publish');
    await expect(d.publish.create(T, s.id, 'u', { pages: [], settings: false })).resolves.toBeDefined();
    await expect(d.publish.create(T, s.id, 'u', { pages: [], theme: false })).resolves.toBeDefined();
  });

  it('rollback brings the settings of that version back with its pages and theme', async () => {
    const { d, s, v1 } = await setup();
    await d.stores.updateSettings(T, s.id, seo(NEW), 'user-a');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect((await d.pages.getPublished(s.id, 'home', 'uk'))?.settings).toEqual(seo(NEW));
    await d.publish.rollback(T, s.id, v1.id, 'user-a');
    expect((await d.pages.getPublished(s.id, 'home', 'uk'))?.settings).toEqual(DEFAULT);
    await d.publish.rollback(T, s.id, v2.id, 'user-a');
    expect((await d.pages.getPublished(s.id, 'home', 'uk'))?.settings).toEqual(seo(NEW));
  });

  it('settingsChanged on the summary: true when never published, then only while the draft differs', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'N', subdomain: 'set-sum', templateId: 'tpl-fashion' }, 'user-a');
    const sum = async () => (await d.stores.summaries(T))[s.id]!;
    expect((await sum()).settingsChanged).toBe(true);
    await d.publish.create(T, s.id, 'user-a');
    expect(await sum()).toMatchObject({ settingsChanged: false, draftVersion: null });
    await d.stores.updateSettings(T, s.id, seo(NEW), 'user-a');
    expect(await sum()).toMatchObject({ settingsChanged: true, draftVersion: '0.0.2' });
    await d.publish.create(T, s.id, 'user-a', { pages: [HOME], settings: false });
    expect((await sum()).settingsChanged).toBe(true);
    await d.publish.create(T, s.id, 'user-a');
    expect(await sum()).toMatchObject({ settingsChanged: false, draftVersion: null });
  });

  it('draft summary of a legacy-equal draft: setting the same values again is not a change', async () => {
    const { d, s } = await setup();
    await d.stores.updateSettings(T, s.id, seo({ description: '' }), 'user-a');
    expect((await d.stores.summaries(T))[s.id]!.settingsChanged).toBe(false);
  });

  it('diff reports settings changed or same against the current version', async () => {
    const { d, s, v1 } = await setup();
    await d.stores.updateSettings(T, s.id, seo(NEW), 'user-a');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect((await d.publish.diff(T, s.id, v1.id)).settings).toBe('changed');
    expect((await d.publish.diff(T, s.id, v2.id)).settings).toBe('same');
  });
});
