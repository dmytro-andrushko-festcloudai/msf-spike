import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, createMockData, parseSettingsPatch, settingsOrDefault } from './index';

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
    ['an unknown settings key', { seo: {}, tracking: {} }, 'tracking'],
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
    await d.pages.saveDraft(T, s.id, 'home', 'uk', { content: [{ type: 'Text', props: { id: 'x', text: 'z' } }], root: { props: { title: 'z' } } }, 'editor', 'user-a');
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

const GA4 = 'G-ABC123XYZ0';
const GTM = 'GTM-5KM2P8Q';
const PIXEL = '123456789012345';
const CODE = 'abcDEF123_-xyz789';
const section = (name: string, fields: Record<string, unknown>) => ({ [name]: fields });
const errorOf = (input: unknown) => {
  const r = parseSettingsPatch(input);
  return r.ok ? null : r.error;
};

describe('parseSettingsPatch: new sections', () => {
  const ok: [string, unknown, unknown][] = [
    ['an e-mail', section('contact', { email: ' info@example.com ' }), section('contact', { email: 'info@example.com' })],
    ['an e-mail of 254 characters', section('contact', { email: `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(57)}.com` }), undefined],
    ['a phone number', section('contact', { phone: '+380 (44) 123-45-67' }), section('contact', { phone: '+380 (44) 123-45-67' })],
    ['null clears a contact field', section('contact', { email: null, phone: null }), section('contact', { email: null, phone: null })],
    ['null clears an ID', section('analytics', { ga4Id: null, searchConsole: null }), section('analytics', { ga4Id: null, searchConsole: null })],
    ['an empty contact field clears it', section('contact', { email: '', phone: '' }), section('contact', { email: null, phone: null })],
    ['a time zone', { timeZone: 'Europe/Kyiv' }, { timeZone: 'Europe/Kyiv' }],
    ['an empty time zone clears it', { timeZone: '' }, { timeZone: null }],
    ['a currency', { currency: 'EUR' }, { currency: 'EUR' }],
    ['an empty currency clears it', { currency: '' }, { currency: null }],
    ['all four tracking IDs', section('analytics', { ga4Id: GA4, gtmId: GTM, metaPixelId: PIXEL, searchConsole: CODE }), section('analytics', { ga4Id: GA4, gtmId: GTM, metaPixelId: PIXEL, searchConsole: CODE })],
    ['the whole Search Console tag, keeping the code', section('analytics', { searchConsole: `<meta name="google-site-verification" content="${CODE}">` }), section('analytics', { searchConsole: CODE })],
    ['only a Pixel', section('analytics', { metaPixelId: PIXEL }), section('analytics', { metaPixelId: PIXEL })],
    ['an empty ID clears it', section('analytics', { ga4Id: '' }), section('analytics', { ga4Id: null })],
    ['maintenance on with a message of 300 characters', section('maintenance', { enabled: true, text: 'a'.repeat(300) }), section('maintenance', { enabled: true, text: 'a'.repeat(300) })],
    ['maintenance off', section('maintenance', { enabled: false }), section('maintenance', { enabled: false })],
    ['an empty message clears it', section('maintenance', { text: '  ' }), section('maintenance', { text: null })],
    ['several sections at once', { seo: { description: 'x' }, contact: { email: 'a@b.co' }, currency: 'PLN' }, { seo: { description: 'x' }, contact: { email: 'a@b.co' }, currency: 'PLN' }],
  ];
  it.each(ok)('accepts %s', (_n, input, value) => {
    const r = parseSettingsPatch(input);
    expect(r.ok).toBe(true);
    if (value !== undefined) expect(r).toEqual({ ok: true, value });
  });

  const bad: [string, unknown, string][] = [
    ['an e-mail without @', section('contact', { email: 'info.example.com' }), 'address like name@example.com'],
    ['an e-mail with two @', section('contact', { email: 'a@b@example.com' }), 'Contact e-mail'],
    ['an e-mail without a dot in the domain', section('contact', { email: 'a@localhost' }), 'Contact e-mail'],
    ['an e-mail with a space', section('contact', { email: 'a b@example.com' }), 'Contact e-mail'],
    ['an e-mail with a line break', section('contact', { email: 'a@example.com\nb@example.com' }), 'Contact e-mail'],
    ['an e-mail with a control character', section('contact', { email: 'a@exam\u0007ple.com' }), 'Contact e-mail'],
    ['an e-mail with markup', section('contact', { email: '<a@example.com>' }), 'Contact e-mail'],
    ['an e-mail of 255 characters', section('contact', { email: `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(58)}.com` }), 'Contact e-mail'],
    ['an e-mail that is not a string', section('contact', { email: 5 }), 'Contact e-mail'],
    ['a phone of words', section('contact', { phone: 'call me' }), 'Contact phone'],
    ['a phone with four digits', section('contact', { phone: '12-34' }), 'Contact phone'],
    ['a phone with five punctuation marks only', section('contact', { phone: '+(-) -' }), 'Contact phone'],
    ['a phone of 25 characters', section('contact', { phone: '1'.repeat(25) }), 'Contact phone'],
    ['a phone with markup', section('contact', { phone: '12345<b>' }), 'Contact phone'],
    ['a phone that is a number', section('contact', { phone: 380441234567 }), 'Contact phone'],
    ['a phone with a line break inside', section('contact', { phone: '12345\n67890' }), 'Contact phone'],
    ['a phone with a tab', section('contact', { phone: '12345\t67890' }), 'Contact phone'],
    ['a phone with a no-break space', section('contact', { phone: '12345\u00a067890' }), 'Contact phone'],
    ['a phone with a line separator', section('contact', { phone: '12345\u202867890' }), 'Contact phone'],
    ['a message with a right-to-left override', section('maintenance', { text: 'abc\u202edef' }), 'maintenance'],
    ['a message with a zero-width space', section('maintenance', { text: 'abc\u200bdef' }), 'maintenance'],
    ['a message with a byte order mark', section('maintenance', { text: 'abc\ufeffdef' }), 'maintenance'],
    ['a message with an isolate', section('maintenance', { text: 'abc\u2066def' }), 'maintenance'],
    ['an e-mail starting with a dot', section('contact', { email: '.a@example.com' }), 'Contact e-mail'],
    ['an e-mail ending the name with a dot', section('contact', { email: 'a.@example.com' }), 'Contact e-mail'],
    ['an e-mail with two dots in a row', section('contact', { email: 'a..b@example.com' }), 'Contact e-mail'],
    ['an e-mail with an apostrophe', section('contact', { email: "o'a@example.com" }), 'Contact e-mail'],
    ['an e-mail with a backtick', section('contact', { email: 'a`b@example.com' }), 'Contact e-mail'],
    ['an e-mail with a percent sign', section('contact', { email: 'a%b@example.com' }), 'Contact e-mail'],
    ['an e-mail with a zero-width space', section('contact', { email: 'a\u200b@example.com' }), 'Contact e-mail'],
    ['a time zone outside the list', { timeZone: 'Mars/Base' }, 'time zone'],
    ['a time zone with a space', { timeZone: 'Europe/Kyiv ' }, 'time zone'],
    ['a time zone in lower case', { timeZone: 'europe/kyiv' }, 'time zone'],
    ['a time zone that climbs up', { timeZone: '../' }, 'time zone'],
    ['a time zone that is a prototype key', { timeZone: '__proto__' }, 'time zone'],
    ['a currency in lower case', { currency: 'usd' }, 'currency'],
    ['a currency outside the list', { currency: 'BTC' }, 'currency'],
    ['a currency that is long', { currency: 'U'.repeat(5000) }, 'currency'],
    ['a currency that is not a string', { currency: 5 }, 'currency'],
    ['a bad Google Analytics ID', section('analytics', { ga4Id: 'g-abc' }), 'Google Analytics ID looks like G-ABC123XYZ0'],
    ['a Google Analytics ID with a space', section('analytics', { ga4Id: 'G-ABC 123XYZ' }), 'Google Analytics ID'],
    ['a bad Tag Manager ID', section('analytics', { gtmId: 'GTM-5k' }), 'Tag Manager ID looks like GTM-ABC1234'],
    ['a Pixel of 14 digits', section('analytics', { metaPixelId: '1'.repeat(14) }), 'Meta Pixel ID'],
    ['a Pixel of 17 digits', section('analytics', { metaPixelId: '1'.repeat(17) }), 'Meta Pixel ID'],
    ['a Search Console tag of another name', section('analytics', { searchConsole: `<meta name="robots" content="${CODE}">` }), 'Search Console'],
    ['a Search Console tag with two content attributes', section('analytics', { searchConsole: `<meta name="google-site-verification" content="${CODE}" content="${CODE}">` }), 'Search Console'],
    ['a Search Console value with a script', section('analytics', { searchConsole: '<script>alert(1)</script>' }), 'Search Console'],
    ['a Search Console value with javascript:', section('analytics', { searchConsole: '<meta name="google-site-verification" content="javascript:alert(1)">' }), 'Search Console'],
    ['a message of 301 characters', section('maintenance', { text: 'a'.repeat(301) }), 'up to 300 characters'],
    ['a message with a line break', section('maintenance', { text: 'a\nb' }), 'maintenance'],
    ['a message with a control character', section('maintenance', { text: 'a\u0007b' }), 'maintenance'],
    ['a message that is not a string', section('maintenance', { text: 5 }), 'maintenance'],
    ['maintenance enabled as a string', section('maintenance', { enabled: 'true' }), 'on or off'],
    ['maintenance enabled as a number', section('maintenance', { enabled: 1 }), 'on or off'],
    ['maintenance enabled as null', section('maintenance', { enabled: null }), 'on or off'],
    ['an unknown key in contact', section('contact', { fax: '1' }), 'settings.contact key "fax"'],
    ['an unknown key in analytics', section('analytics', { hotjarId: '1' }), 'settings.analytics key "hotjarId"'],
    ['an unknown key in maintenance', section('maintenance', { until: '1' }), 'settings.maintenance key "until"'],
    ['an unknown key in seo', section('seo', { keywords: '1' }), 'settings.seo key "keywords"'],
    ['an unknown top-level key', { tracking: {} }, 'Unknown settings key "tracking"'],
    ['contact as an array', { contact: [] }, 'settings.contact'],
    ['contact as null', { contact: null }, 'settings.contact'],
    ['analytics as a string', { analytics: 'G-ABC123XYZ0' }, 'settings.analytics'],
    ['maintenance as a boolean', { maintenance: true }, 'settings.maintenance'],
  ];
  it.each(bad)('rejects %s', (_n, input, mention) => {
    expect(errorOf(input)).toContain(mention);
  });

  it.each(['contact', 'analytics', 'maintenance', 'seo'])('rejects an own __proto__, constructor or prototype key in %s as unknown', (name) => {
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const input = JSON.parse(`{"${name}":{"${key}":{"x":1}}}`);
      expect(errorOf(input), `${name}.${key}`).toContain(`Unknown settings.${name} key "${key}"`);
    }
    expect(errorOf(JSON.parse('{"__proto__":{"x":1}}'))).toContain('Unknown settings key "__proto__"');
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('rejects values that are not objects at the top and in every section', () => {
    for (const bad of ['x', 5, true, undefined, [], [{ seo: {} }]]) expect(parseSettingsPatch(bad).ok, String(bad)).toBe(false);
  });
});

describe('stores.updateSettings: new sections', () => {
  const B = 'tenant-b';
  const S = 'store-b1';

  it('merges each section by field, keeps the others and drops what is cleared with its section', async () => {
    const d = createMockData();
    const a = await d.stores.updateSettings(B, S, section('contact', { email: 'info@example.com' }), 'user-b');
    expect(a.settings.contact).toEqual({ email: 'info@example.com' });
    const b = await d.stores.updateSettings(B, S, section('contact', { phone: '+380 44 123 45 67' }), 'user-b');
    expect(b.settings.contact).toEqual({ email: 'info@example.com', phone: '+380 44 123 45 67' });
    const c = await d.stores.updateSettings(B, S, section('contact', { email: '' }), 'user-b');
    expect(c.settings.contact).toEqual({ phone: '+380 44 123 45 67' });
    expect('email' in c.settings.contact!).toBe(false);
    const e = await d.stores.updateSettings(B, S, section('contact', { phone: '' }), 'user-b');
    expect('contact' in e.settings).toBe(false);
    expect(e.settings.seo).toEqual(DEFAULT.seo);
  });

  it('stores time zone, currency, analytics and maintenance, and an empty string removes the key', async () => {
    const d = createMockData();
    const a = await d.stores.updateSettings(B, S, { timeZone: 'Europe/Kyiv', currency: 'EUR', analytics: { ga4Id: GA4, metaPixelId: PIXEL }, maintenance: { enabled: true, text: 'Back soon' } }, 'user-b');
    expect(a.settings).toMatchObject({ timeZone: 'Europe/Kyiv', currency: 'EUR', analytics: { ga4Id: GA4, metaPixelId: PIXEL }, maintenance: { enabled: true, text: 'Back soon' } });
    const b = await d.stores.updateSettings(B, S, { timeZone: '', currency: '', analytics: { ga4Id: '', metaPixelId: '' }, maintenance: { enabled: false, text: '' } }, 'user-b');
    expect(b.settings).toEqual(DEFAULT);
    expect(Object.keys(b.settings)).toEqual(['seo']);
  });

  it('keeps the message when only the switch changes', async () => {
    const d = createMockData();
    await d.stores.updateSettings(B, S, section('maintenance', { enabled: true, text: 'Back soon' }));
    const off = await d.stores.updateSettings(B, S, section('maintenance', { enabled: false }));
    expect(off.settings.maintenance).toEqual({ enabled: false, text: 'Back soon' });
    const on = await d.stores.updateSettings(B, S, section('maintenance', { enabled: true }));
    expect(on.settings.maintenance).toEqual({ enabled: true, text: 'Back soon' });
  });

  it('saving the same values again is not an error and changes nothing', async () => {
    const d = createMockData();
    const patch = { contact: { email: 'info@example.com' }, analytics: { metaPixelId: PIXEL } };
    const once = await d.stores.updateSettings(B, S, patch);
    const twice = await d.stores.updateSettings(B, S, patch);
    expect(twice.settings).toEqual(once.settings);
  });

  it('changes nothing and writes no run when a field is wrong, even if another field is fine', async () => {
    const d = createMockData();
    const before = await d.stores.get(B, S);
    const bad = [
      { contact: { email: 'info@example.com' }, analytics: { gtmId: 'GTM-5k' } },
      { currency: 'EUR', contact: { phone: 'x' } },
      { maintenance: { enabled: true }, timeZone: 'Mars/Base' },
      { contact: { email: 'a@b.co', fax: '1' } },
      { contact: {}, analytics: {} },
      JSON.parse('{"analytics":{"__proto__":{"x":1}}}'),
      { analytics: [] },
      { analytics: null },
    ];
    for (const input of bad) await expect(d.stores.updateSettings(B, S, input as never)).rejects.toThrow(ValidationError);
    expect(await d.stores.get(B, S)).toEqual(before);
    expect((await d.runs.list(B, S)).filter((r) => r.kind === 'settings')).toEqual([]);
  });

  it('is for the owner of the site: another tenant, a template and an unknown site change nothing, in every section', async () => {
    const d = createMockData();
    const before = await d.stores.get(B, S);
    const patches = [section('contact', { email: 'x@example.com' }), { timeZone: 'Europe/Kyiv' }, { currency: 'EUR' }, section('analytics', { ga4Id: GA4 }), section('maintenance', { enabled: true })];
    for (const patch of patches) {
      await expect(d.stores.updateSettings('tenant-a', S, patch)).rejects.toThrow(ForbiddenError);
      await expect(d.stores.updateSettings(B, 'tpl-business', patch)).rejects.toThrow(ForbiddenError);
      await expect(d.stores.updateSettings(B, 'nope', patch)).rejects.toThrow(NotFoundError);
    }
    expect(await d.stores.get(B, S)).toEqual(before);
    expect((await d.runs.list(B, S)).filter((r) => r.kind === 'settings')).toEqual([]);
    expect((await d.stores.get('tenant-a', 'store-a')).settings).toEqual(DEFAULT);
  });

  it('writes a settings run that holds no values', async () => {
    const d = createMockData();
    await d.stores.updateSettings(B, S, { contact: { email: 'secret@example.com', phone: '+380 44 999 88 77' }, analytics: { ga4Id: GA4 }, maintenance: { enabled: true, text: 'Back soon' } }, 'user-b');
    const runs = (await d.runs.list(B, S)).filter((r) => r.kind === 'settings');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'done', createdBy: 'user-b', steps: [{ name: 'settings', status: 'done' }] });
    const text = JSON.stringify(runs);
    for (const value of ['secret@example.com', '999 88 77', GA4, 'Back soon']) expect(text).not.toContain(value);
  });

  it('does not touch the live version before a publish', async () => {
    const d = createMockData();
    const liveId = (await d.publish.current(B, S))!;
    await d.stores.updateSettings(B, S, { maintenance: { enabled: true } });
    expect((await d.publish.list(B, S)).find((v) => v.id === liveId)!.settings).toEqual(DEFAULT);
    expect((await d.pages.getPublished(S, 'home', 'uk'))?.settings).toEqual(DEFAULT);
  });
});

describe('the currency of a site', () => {
  const B = 'tenant-b';
  const S = 'store-b1';
  const buyer = { name: 'Ann', phone: '+380501234567' };

  it('changes on a site without orders, leaves the prices that have their own currency and starts new products in the new one', async () => {
    const d = createMockData();
    await d.shop.updateProduct(B, S, 'gr-1', { price: { amount: 9, currency: 'USD' } });
    await d.stores.updateSettings(B, S, { currency: 'EUR' });
    const gr1 = (await d.shop.products(B, S)).find((p) => p.id === 'gr-1')!;
    expect(gr1.price).toEqual({ amount: 9, currency: 'USD' });
    const made = await d.shop.createProduct(B, S, { title: 'Mug', price: 12.5 });
    expect(made.price).toEqual({ amount: 12.5, currency: 'EUR' });
  });

  it('is refused once the site has an order, with a plain message, and nothing changes', async () => {
    const d = createMockData();
    await d.shop.placeOrder(B, S, { ...buyer, lines: [{ productId: 'gr-1', quantity: 1 }] });
    const before = await d.stores.get(B, S);
    const attempt = d.stores.updateSettings(B, S, { currency: 'EUR' });
    await expect(attempt).rejects.toThrow(ConflictError);
    await expect(attempt).rejects.toThrow('Create a new site if you need another currency');
    await expect(d.stores.updateSettings(B, S, { currency: 'EUR', contact: { email: 'a@b.co' } })).rejects.toThrow(ConflictError);
    expect(await d.stores.get(B, S)).toEqual(before);
  });

  it('may be saved again unchanged after an order, and other settings still change', async () => {
    const d = createMockData();
    await d.stores.updateSettings(B, S, { currency: 'EUR' });
    await d.shop.placeOrder(B, S, { ...buyer, lines: [{ productId: 'gr-1', quantity: 1 }] });
    await expect(d.stores.updateSettings(B, S, { currency: 'EUR' })).resolves.toBeDefined();
    await expect(d.stores.updateSettings(B, S, { contact: { email: 'a@b.co' } })).resolves.toBeDefined();
    await expect(d.stores.updateSettings(B, S, { currency: 'UAH' })).rejects.toThrow(ConflictError);
    await expect(d.stores.updateSettings(B, S, { currency: '' })).rejects.toThrow(ConflictError);
  });

  it('counts only orders of this site', async () => {
    const d = createMockData();
    await d.shop.placeOrder(B, S, { ...buyer, lines: [{ productId: 'gr-1', quantity: 1 }] });
    await expect(d.stores.updateSettings(B, 'store-b2', { currency: 'PLN' })).resolves.toBeDefined();
    await expect(d.stores.updateSettings(B, S, { currency: 'PLN' })).rejects.toThrow(ConflictError);
  });
});

describe('settings state', () => {
  const FULL = {
    seo: { titleTemplate: '%page_title% | N', description: 'D' },
    currency: 'EUR',
    timeZone: 'Europe/Kyiv',
    contact: { email: 'info@example.com', phone: '+380 44 123 45 67' },
    analytics: { ga4Id: GA4, gtmId: GTM, metaPixelId: PIXEL, searchConsole: CODE },
    maintenance: { enabled: true, text: 'Back soon' },
  };

  it('settingsOrDefault keeps every section and ignores what is not a setting', () => {
    expect(settingsOrDefault(FULL)).toEqual(FULL);
    expect(settingsOrDefault({ ...FULL, extra: 1, contact: { email: 'a@b.co', fax: 'x' } } as never)).toEqual({ ...FULL, contact: { email: 'a@b.co' } });
    expect(settingsOrDefault({ seo: { titleTemplate: '', description: '' }, maintenance: { enabled: 'yes' } } as never)).toEqual(DEFAULT);
    expect(settingsOrDefault(undefined)).toEqual(DEFAULT);
    expect(settingsOrDefault({ seo: DEFAULT.seo, contact: {}, analytics: {} } as never)).toEqual(DEFAULT);
  });

  it('survives a restart and reaches the live version through getPublished', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const s = await d.stores.create(T, { name: 'N', subdomain: 'set-keep', templateId: 'tpl-fashion' }, 'user-a');
    await d.stores.updateSettings(T, s.id, FULL, 'user-a');
    await d.publish.create(T, s.id, 'user-a');
    const again = createMockData({ statePath });
    expect((await again.stores.get(T, s.id)).settings).toEqual(FULL);
    expect((await again.pages.getPublished(s.id, 'home', 'uk'))?.settings).toEqual(FULL);
    expect((await again.publish.list(T, s.id))[0]!.settings).toEqual(FULL);
  });

  it('a state from before the new sections reads as it did, with no empty sections added', async () => {
    const statePath = tmpState();
    createMockData({ statePath });
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.stores['store-a'].settings = { seo: { titleTemplate: 'T', description: 'D' }, currency: 'EUR' };
    writeFileSync(statePath, JSON.stringify(raw));
    const d = createMockData({ statePath });
    expect((await d.stores.get('tenant-a', 'store-a')).settings).toEqual({ seo: { titleTemplate: 'T', description: 'D' }, currency: 'EUR' });
  });

  it('a version carries the new sections, a rollback brings back the settings of that version, and a second site is not touched', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'N', subdomain: 'set-new1', templateId: 'tpl-fashion' }, 'user-a');
    const other = await d.stores.create(T, { name: 'O', subdomain: 'set-new2', templateId: 'tpl-fashion' }, 'user-a');
    await d.publish.create(T, other.id, 'user-a');
    const v1 = await d.publish.create(T, s.id, 'user-a');
    await d.stores.updateSettings(T, s.id, { maintenance: { enabled: true, text: 'Back soon' }, contact: { email: 'info@example.com' } }, 'user-a');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect(v2.settings.maintenance).toEqual({ enabled: true, text: 'Back soon' });
    expect(v1.settings.maintenance).toBeUndefined();
    expect((await d.pages.getPublished(s.id, 'home', 'uk'))?.settings.contact).toEqual({ email: 'info@example.com' });
    expect((await d.pages.getPublished(other.id, 'home', 'uk'))?.settings).toEqual(DEFAULT);
    await d.publish.rollback(T, s.id, v1.id, 'user-a');
    expect((await d.pages.getPublished(s.id, 'home', 'uk'))?.settings).toEqual(DEFAULT);
    await d.publish.rollback(T, s.id, v2.id, 'user-a');
    expect((await d.pages.getPublished(s.id, 'home', 'uk'))?.settings.maintenance?.enabled).toBe(true);
    expect((await d.pages.getPublished(other.id, 'home', 'uk'))?.settings).toEqual(DEFAULT);
  });

  it('settings: true alone publishes the new sections', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'N', subdomain: 'set-new3', templateId: 'tpl-fashion' }, 'user-a');
    await d.publish.create(T, s.id, 'user-a');
    await d.stores.updateSettings(T, s.id, { analytics: { ga4Id: GA4 } }, 'user-a');
    const v = await d.publish.create(T, s.id, 'user-a', { pages: [], theme: false, settings: true });
    expect(v.settings.analytics).toEqual({ ga4Id: GA4 });
  });
});

describe('maintenance text and the other fixes of the review', () => {
  const B = 'tenant-b';
  const S = 'store-b1';

  it('keeps a message prepared while the mode is off, and shows it back', async () => {
    const d = createMockData();
    const saved = await d.stores.updateSettings(B, S, { maintenance: { text: 'Back on Monday' } });
    expect(saved.settings.maintenance).toEqual({ enabled: false, text: 'Back on Monday' });
    expect((await d.stores.get(B, S)).settings.maintenance).toEqual({ enabled: false, text: 'Back on Monday' });
    const on = await d.stores.updateSettings(B, S, { maintenance: { enabled: true } });
    expect(on.settings.maintenance).toEqual({ enabled: true, text: 'Back on Monday' });
  });

  it('keeps the switch alone without a message, so the default message applies', async () => {
    const d = createMockData();
    const on = await d.stores.updateSettings(B, S, { maintenance: { enabled: true } });
    expect(on.settings.maintenance).toEqual({ enabled: true });
    const cleared = await d.stores.updateSettings(B, S, { maintenance: { enabled: false } });
    expect('maintenance' in cleared.settings).toBe(false);
  });

  it('clears contact and analytics fields with null as with an empty string', async () => {
    const d = createMockData();
    await d.stores.updateSettings(B, S, { contact: { email: 'a@b.co' }, analytics: { ga4Id: GA4 } });
    const r = await d.stores.updateSettings(B, S, { contact: { email: null }, analytics: { ga4Id: null } } as never);
    expect(r.settings).toEqual(DEFAULT);
  });

  it('keeps only the known seo fields of a stored state', () => {
    const s = settingsOrDefault({ seo: { titleTemplate: 'T', description: 'D', evil: 'x' } } as never);
    expect(s.seo).toEqual({ titleTemplate: 'T', description: 'D' });
  });

  it('names the wrong field of contact and analytics in plain words', () => {
    expect(errorOf(section('contact', { email: 'x' }))).toBe('Contact e-mail: enter an address like name@example.com');
    expect(errorOf(section('contact', { phone: 'x' }))).toMatch(/^Contact phone: /);
    expect(errorOf(section('analytics', { searchConsole: 'x' }))).toContain('exactly as Google shows it');
  });
});

describe('pages.getLiveSettings', () => {
  const on = { maintenance: { enabled: true, text: 'Soon' } };

  it('reads the live version, not the draft', async () => {
    const data = createMockData({});
    expect(await data.pages.getLiveSettings('store-a')).toEqual(DEFAULT);
    await data.stores.updateSettings(T, 'store-a', on, 'user-a');
    expect(await data.pages.getLiveSettings('store-a')).toEqual(DEFAULT);
    await data.publish.create(T, 'store-a', 'user-a', { settings: true });
    expect(await data.pages.getLiveSettings('store-a')).toEqual({ ...DEFAULT, ...on });
    await data.stores.updateSettings(T, 'store-a', { maintenance: { enabled: false } }, 'user-a');
    expect((await data.pages.getLiveSettings('store-a'))?.maintenance?.enabled).toBe(true);
  });

  it('is null for a site that was never published and for an unknown site', async () => {
    const data = createMockData({});
    const created = await data.stores.create(T, { name: 'N', subdomain: 'fresh', templateId: 'tpl-fashion' }, 'user-a');
    await data.stores.updateSettings(T, created.id, on, 'user-a');
    expect(await data.pages.getLiveSettings(created.id)).toBeNull();
    expect(await data.pages.getLiveSettings('nope')).toBeNull();
  });

  it('does not show the settings of one site for another, and follows a rollback', async () => {
    const data = createMockData({});
    const first = (await data.publish.list(T, 'store-a'))[0]!;
    await data.stores.updateSettings(T, 'store-a', on, 'user-a');
    await data.publish.create(T, 'store-a', 'user-a', { settings: true });
    expect((await data.pages.getLiveSettings('store-b1'))?.maintenance).toBeUndefined();
    await data.publish.rollback(T, 'store-a', first.id, 'user-a');
    expect((await data.pages.getLiveSettings('store-a'))?.maintenance).toBeUndefined();
  });
});
