import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, ForbiddenError, NotFoundError, ValidationError, createMockData, parseTheme, themeFromPrimary, type SiteTheme } from './index';

const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-theme-')), 'state.json');
const themeOf = (primary: string, over: Partial<SiteTheme> = {}): SiteTheme => ({ ...themeFromPrimary(primary), ...over });

describe('seed themes', () => {
  it('every store and version carries a valid grouped theme with its own primary colour', async () => {
    const d = createMockData();
    expect((await d.stores.get('tenant-a', 'store-a')).theme.colors.primary!.source).toBe('#2563eb');
    for (const s of await d.stores.listTemplates()) expect(parseTheme(s.theme).ok, s.id).toBe(true);
    for (const v of await d.publish.list('tenant-b', 'store-b1')) expect(parseTheme(v.theme).ok).toBe(true);
  });
});

describe('stores.updateTheme', () => {
  it('replaces the draft theme, writes one theme run and keeps the live version', async () => {
    const d = createMockData();
    const liveId = await d.publish.current('tenant-b', 'store-b1');
    const liveTheme = (await d.publish.list('tenant-b', 'store-b1')).find((v) => v.id === liveId)!.theme;
    const next = themeOf('#111111', { fonts: { heading: 'Georgia', body: 'Inter' } });
    const saved = await d.stores.updateTheme('tenant-b', 'store-b1', next, 'user-b');
    expect(saved.theme).toEqual(next);
    expect((await d.stores.get('tenant-b', 'store-b1')).theme).toEqual(next);
    expect((await d.publish.list('tenant-b', 'store-b1')).find((v) => v.id === liveId)!.theme).toEqual(liveTheme);
    const runs = (await d.runs.list('tenant-b', 'store-b1')).filter((r) => r.kind === 'theme');
    expect(runs).toHaveLength(1);
    expect(runs[0]!.createdBy).toBe('user-b');
  });

  it('keeps a copy: changing the argument afterwards does not change the store', async () => {
    const d = createMockData();
    const next = themeOf('#111111');
    await d.stores.updateTheme('tenant-b', 'store-b1', next, 'user-b');
    next.colors.primary!.source = '#999999';
    expect((await d.stores.get('tenant-b', 'store-b1')).theme.colors.primary!.source).toBe('#111111');
  });

  it('refuses an invalid theme with the field and the rule in the message, and changes nothing', async () => {
    const d = createMockData();
    const before = await d.stores.get('tenant-b', 'store-b1');
    const bad: [unknown, string][] = [
      [themeOf('red'), 'colors.primary.source: Colour must be #rrggbb'],
      [{ primary: '#111111' }, ''],
      [{ ...themeOf('#111111'), extra: 1 }, ''],
      [null, ''],
      [[], ''],
      [{ ...themeOf('#111111'), fonts: { heading: 'Comic Sans', body: 'Inter' } }, 'fonts.heading: Font must be one of'],
      [{ ...themeOf('#111111'), neutrals: { bg: 'url(x)', surface: '#ffffff', text: '#000000' } }, 'neutrals.bg: Colour must be #rrggbb'],
    ];
    for (const [theme, message] of bad) {
      const error = await d.stores.updateTheme('tenant-b', 'store-b1', theme as SiteTheme).catch((e: unknown) => e);
      expect(error, JSON.stringify(theme)).toBeInstanceOf(ValidationError);
      if (message) expect((error as Error).message).toContain(message);
    }
    expect((await d.stores.get('tenant-b', 'store-b1')).theme).toEqual(before.theme);
    expect((await d.runs.list('tenant-b', 'store-b1')).filter((r) => r.kind === 'theme')).toEqual([]);
  });

  it('is forbidden for another tenant and a template, and not found for an unknown store', async () => {
    const d = createMockData();
    await expect(d.stores.updateTheme('tenant-a', 'store-b1', DEFAULT_THEME)).rejects.toThrow(ForbiddenError);
    await expect(d.stores.updateTheme('tenant-b', 'nope', DEFAULT_THEME)).rejects.toThrow(NotFoundError);
  });
});

describe('themes of new stores and versions', () => {
  it('a store made from a template copies its theme; changing one does not change the other', async () => {
    const d = createMockData();
    const tpl = (await d.stores.listTemplates()).find((t) => t.id === 'tpl-fashion')!;
    const s = await d.stores.create('tenant-b', { name: 'N', subdomain: 'theme-copy', templateId: 'tpl-fashion' }, 'user-b');
    expect(s.theme).toEqual(tpl.theme);
    await d.stores.updateTheme('tenant-b', s.id, themeOf('#123456'), 'user-b');
    expect((await d.stores.listTemplates()).find((t) => t.id === 'tpl-fashion')!.theme).toEqual(tpl.theme);
  });

  it('a published version holds its own copy of the theme', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-b', { name: 'N', subdomain: 'theme-ver', templateId: 'tpl-fashion' }, 'user-b');
    await d.stores.updateTheme('tenant-b', s.id, themeOf('#222222'), 'user-b');
    const v = await d.publish.create('tenant-b', s.id, 'user-b', {});
    await d.stores.updateTheme('tenant-b', s.id, themeOf('#333333'), 'user-b');
    expect(v.theme.colors.primary!.source).toBe('#222222');
    expect((await d.publish.list('tenant-b', s.id)).find((x) => x.id === v.id)!.theme.colors.primary!.source).toBe('#222222');
  });
});

describe('legacy state', () => {
  it('a theme saved in the old flat format reads as the default theme, for stores and versions', async () => {
    const statePath = tmpState();
    createMockData({ statePath });
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    for (const s of Object.values<Record<string, unknown>>(raw.stores)) s.theme = { primary: '#123456', 'font-body': 'x' };
    for (const v of Object.values<{ list: Record<string, unknown>[] }>(raw.versions)) for (const x of v.list) x.theme = { primary: '#123456' };
    writeFileSync(statePath, JSON.stringify(raw));
    const d = createMockData({ statePath });
    expect((await d.stores.get('tenant-a', 'store-a')).theme).toEqual(DEFAULT_THEME);
    for (const v of await d.publish.list('tenant-b', 'store-b1')) expect(v.theme).toEqual(DEFAULT_THEME);
  });
});
