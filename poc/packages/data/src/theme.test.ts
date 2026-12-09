import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError, createMockData, themeEntryError } from './index';

describe('themeEntryError', () => {
  it('accepts unprefixed names with safe values and says why otherwise', () => {
    expect(themeEntryError('primary', '#0b5fff')).toBeNull();
    expect(themeEntryError('font-body', "system-ui, 'Segoe UI'")).toBeNull();
    expect(themeEntryError('--primary', '#0b5fff')).toBe('invalid name');
    expect(themeEntryError('Primary', '#0b5fff')).toBe('invalid name');
    expect(themeEntryError('primary', 'url(//evil)')).toBe('unsafe value');
    expect(themeEntryError('primary', 1)).toBe('unsafe value');
  });
});

describe('stores.updateTheme', () => {
  it('replaces by default, merges on request, and keeps the live version', async () => {
    const d = createMockData();
    const liveId = await d.publish.current('tenant-b', 'store-b1');
    const liveTheme = (await d.publish.list('tenant-b', 'store-b1')).find((v) => v.id === liveId)!.theme;
    await d.stores.updateTheme('tenant-b', 'store-b1', { primary: ' #111111 ', accent: '#222222' }, 'user-b');
    expect((await d.stores.get('tenant-b', 'store-b1')).theme).toEqual({ primary: '#111111', accent: '#222222' });
    const merged = await d.stores.updateTheme('tenant-b', 'store-b1', { primary: '#333333' }, 'user-b', { merge: true });
    expect(merged.theme).toEqual({ primary: '#333333', accent: '#222222' });
    expect((await d.stores.updateTheme('tenant-b', 'store-b1', { bg: '#444444' }, 'user-b')).theme).toEqual({ bg: '#444444' });
    expect((await d.publish.list('tenant-b', 'store-b1')).find((v) => v.id === liveId)!.theme).toEqual(liveTheme);
    expect((await d.runs.list('tenant-b', 'store-b1')).filter((r) => r.kind === 'theme')).toHaveLength(3);
  });

  it('validates everything first: nothing changes and no run is written', async () => {
    const d = createMockData();
    const before = await d.stores.get('tenant-b', 'store-b1');
    const bad: Record<string, string>[] = [{ ok: '#111111', 'Bad Key': '#222222' }, { ok: 'red;x' }, null as never];
    for (const theme of bad) await expect(d.stores.updateTheme('tenant-b', 'store-b1', theme)).rejects.toThrow(ValidationError);
    const many = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`c${i}`, '#111111']));
    await expect(d.stores.updateTheme('tenant-b', 'store-b1', many)).rejects.toThrow(ValidationError);
    const twenty = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`c${i}`, '#111111']));
    await d.stores.updateTheme('tenant-b', 'store-b1', twenty);
    await expect(d.stores.updateTheme('tenant-b', 'store-b1', { extra: '#111111' }, 'u', { merge: true })).rejects.toThrow(ValidationError);
    await expect(d.stores.updateTheme('tenant-a', 'store-b1', { a: '#111111' })).rejects.toThrow(ForbiddenError);
    await expect(d.stores.updateTheme('tenant-b', 'nope', { a: '#111111' })).rejects.toThrow(NotFoundError);
    expect((await d.stores.get('tenant-b', 'store-b1')).theme).toEqual(twenty);
    expect(before.theme).not.toEqual(twenty);
    expect((await d.runs.list('tenant-b', 'store-b1')).filter((r) => r.kind === 'theme')).toHaveLength(1);
  });
});
