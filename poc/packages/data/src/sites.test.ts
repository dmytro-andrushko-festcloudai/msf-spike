import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validatePage } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  ValidationError,
  createJobs,
  createMockData,
  profileOf,
  seedJobs,
  toHistory,
  type DataStore,
} from './index';

const historyOf = async (d: DataStore, tenantId: string, storeId: string) =>
  toHistory(
    await d.runs.list(tenantId, storeId),
    await d.publish.list(tenantId, storeId),
    await d.publish.current(tenantId, storeId),
  );

describe('deployment profile', () => {
  it('is static-edge for a static site and follows the tier for a dynamic one', () => {
    expect(profileOf({ serveType: 'static', tier: 'shared' })).toBe('static-edge');
    expect(profileOf({ serveType: 'dynamic', tier: 'shared' })).toBe('dynamic-shared');
    expect(profileOf({ serveType: 'dynamic', tier: 'dedicated' })).toBe('dynamic-dedicated');
  });

  it('is on every store summary with the serve type', async () => {
    const b = await createMockData().stores.summaries('tenant-b');
    expect(b['site-b4']).toMatchObject({ serveType: 'static', tier: 'shared', profile: 'static-edge' });
    expect(b['store-b1']).toMatchObject({ serveType: 'dynamic', tier: 'dedicated', profile: 'dynamic-dedicated' });
    expect(b['store-b2']).toMatchObject({ serveType: 'dynamic', tier: 'shared', profile: 'dynamic-shared' });
  });

  it('defaults to dynamic for state files written before serve types', async () => {
    const p = join(mkdtempSync(join(tmpdir(), 'poc-sites-')), 'state.json');
    createMockData({ statePath: p });
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    for (const s of Object.values<Record<string, unknown>>(raw.stores)) delete s.serveType;
    writeFileSync(p, JSON.stringify(raw));
    const d = createMockData({ statePath: p });
    expect((await d.stores.get('tenant-b', 'site-b4')).serveType).toBe('dynamic');
    expect((await d.stores.summaries('tenant-a'))['store-a']).toMatchObject({ serveType: 'dynamic', profile: 'dynamic-shared' });
  });
});

describe('seeded sites', () => {
  it('has three static templates, two shop templates and two server templates without a shop', async () => {
    const d = createMockData();
    const templates = Object.fromEntries((await d.stores.listTemplates()).map((t) => [t.id, t]));
    expect(Object.fromEntries(Object.values(templates).map((t) => [t.id, [t.name, t.serveType]]))).toEqual({
      'tpl-fashion': ['Мода', 'dynamic'], // uk-input: seed name
      'tpl-grocery': ['Бакалія', 'dynamic'], // uk-input: seed name
      'tpl-business': ['Бізнес та послуги', 'static'], // uk-input: seed name
      'tpl-landing': ['Лендінг', 'static'], // uk-input: seed name
      'tpl-empty': ['Порожній сайт', 'static'], // uk-input: seed name
      'tpl-blog': ['Блог', 'dynamic'], // uk-input: seed name
      'tpl-event': ['Подія', 'dynamic'], // uk-input: seed name
    });
    expect(Object.values(templates).filter((t) => t.supportsShop).map((t) => t.id).sort()).toEqual(['tpl-fashion', 'tpl-grocery']);
    for (const id of ['tpl-business', 'tpl-landing', 'tpl-empty', 'tpl-blog', 'tpl-event']) {
      const pages = await d.pages.list('platform', id);
      expect(pages.length, id).toBeGreaterThanOrEqual(1);
      expect(pages.length, id).toBeLessThanOrEqual(3);
      for (const p of pages) {
        const draft = await d.pages.getDraft('platform', id, p.slug, p.locale);
        expect(validatePage(draft.data).ok, `${id}/${p.slug}`).toBe(true);
      }
    }
    const empty = await d.pages.list('platform', 'tpl-empty');
    expect(empty.map((p) => p.slug)).toEqual(['home']);
    expect((await d.pages.getDraft('platform', 'tpl-empty', 'home', 'uk')).data.content.map((c) => c.type)).toEqual(['Banner']);
  });

  it('keeps store-b1..b3 dynamic and seeds site-b4 as a published static site of tenant B', async () => {
    const d = createMockData();
    for (const id of ['store-b1', 'store-b2', 'store-b3']) expect((await d.stores.get('tenant-b', id)).serveType).toBe('dynamic');
    const site = await d.stores.get('tenant-b', 'site-b4');
    expect(site).toMatchObject({ name: 'Сайт-візитка', serveType: 'static', tier: 'shared', subdomain: 'site-b4' }); // uk-input: seed name
    expect(await d.domains.resolve('site-b4.localhost')).toEqual({ storeId: 'site-b4', tenantId: 'tenant-b' });
    expect((await d.pages.list('tenant-b', 'site-b4')).map((p) => p.slug)).toEqual(['home', 'services', 'contact']);
    expect(await d.pages.getPublished('site-b4', 'services', 'uk')).not.toBeNull();

    const h = await historyOf(d, 'tenant-b', 'site-b4');
    expect(h.liveVersion).toBe('0.0.2');
    expect(h.runs.map((r) => [r.id, r.kind, r.version, r.status, r.live])).toEqual([
      ['seed-run-site-b4-v2', 'publish', '0.0.2', 'done', true],
      ['seed-run-site-b4-1', 'provision', '0.0.1', 'done', false],
    ]);
    const job = (await createJobs(d, { seed: seedJobs() }).list('tenant-b')).find((j) => j.id === 'seed-job-site-b4');
    expect(job).toMatchObject({ kind: 'provision', status: 'done', storeId: 'site-b4', createdBy: 'user-b' });
  });
});

describe('static sites', () => {
  it('a store provisioned from a static template is static and shared', async () => {
    const d = createMockData();
    const job = await createJobs(d).start('tenant-b', { name: 'L', subdomain: 'land-one', templateId: 'tpl-landing' });
    expect(job.status).toBe('done');
    expect(await d.stores.get('tenant-b', job.storeId!)).toMatchObject({ serveType: 'static', tier: 'shared' });
    const shop = await d.stores.create('tenant-b', { name: 'S', subdomain: 'shop-one', templateId: 'tpl-fashion' });
    expect(shop.serveType).toBe('dynamic');
  });

  it('refuses a dedicated pool for a static template and starts no job', async () => {
    const d = createMockData();
    const jobs = createJobs(d);
    const input = { name: 'L', subdomain: 'land-two', templateId: 'tpl-business', tier: 'dedicated' as const };
    await expect(jobs.start('tenant-b', input)).rejects.toThrow(new ValidationError('A static site has no dedicated pool'));
    await expect(d.stores.create('tenant-b', input)).rejects.toThrow(ValidationError);
    expect(await jobs.list('tenant-b')).toEqual([]);
    expect(await d.domains.resolve('land-two.localhost')).toBeNull();
  });

  it('cannot migrate off the static edge', async () => {
    const d = createMockData();
    const jobs = createJobs(d);
    await expect(jobs.migrate('tenant-b', 'site-b4', { tier: 'dedicated' })).rejects.toThrow(
      new ConflictError('A static site runs on the static edge'),
    );
    await expect(d.stores.setTier('tenant-b', 'site-b4', 'dedicated')).rejects.toThrow(ConflictError);
    expect(await jobs.list('tenant-b')).toEqual([]);
    expect((await d.stores.get('tenant-b', 'site-b4')).tier).toBe('shared');
  });

  it('upgrades to dynamic once, with one done convert run', async () => {
    const d = createMockData();
    const store = await d.stores.update('tenant-b', 'site-b4', { serveType: 'dynamic', name: ' Studio ' }, 'user-b');
    expect(store).toMatchObject({ serveType: 'dynamic', tier: 'shared', name: 'Studio', updatedBy: 'user-b' });
    expect((await d.stores.summaries('tenant-b'))['site-b4']).toMatchObject({ profile: 'dynamic-shared' });

    const [newest, ...rest] = (await historyOf(d, 'tenant-b', 'site-b4')).runs;
    expect(newest).toMatchObject({ kind: 'convert', status: 'done', attempt: 1, by: 'user-b', version: null, live: false });
    expect(newest!.startedAt).toBe(store.updatedAt);
    expect(newest!.steps).toEqual([{ name: 'convert', status: 'done', startedAt: store.updatedAt, finishedAt: store.updatedAt }]);
    expect(rest.filter((r) => r.kind === 'convert')).toEqual([]);
    expect((await d.runs.list('tenant-b', 'site-b4'))[0]!.jobId).toBeUndefined();

    await expect(d.stores.update('tenant-b', 'site-b4', { serveType: 'dynamic' })).rejects.toThrow(ConflictError);
    expect((await d.runs.list('tenant-b', 'site-b4')).filter((r) => r.kind === 'convert')).toHaveLength(1);
  });

  it('validates the whole patch before changing anything', async () => {
    const d = createMockData();
    const before = await d.stores.get('tenant-b', 'site-b4');
    await expect(d.stores.update('tenant-b', 'site-b4', { serveType: 'dynamic', name: '  ' })).rejects.toThrow(ValidationError);
    await expect(d.stores.update('tenant-b', 'site-b4', { serveType: 'static' })).rejects.toThrow(ValidationError);
    await expect(d.stores.update('tenant-b', 'site-b4', {})).rejects.toThrow(ValidationError);
    await expect(d.stores.update('tenant-a', 'site-b4', { serveType: 'dynamic' })).rejects.toThrow(ForbiddenError);
    await expect(d.stores.update('platform', 'tpl-business', { serveType: 'dynamic' })).rejects.toThrow(ValidationError);
    await expect(d.stores.update('tenant-b', 'store-b2', { serveType: 'dynamic', name: 'X' })).rejects.toThrow(ConflictError);
    expect(await d.stores.get('tenant-b', 'site-b4')).toEqual(before);
    expect((await d.stores.get('tenant-b', 'store-b2')).name).toBe('Магазин B2'); // uk-input: seed name
    expect((await d.runs.list('tenant-b')).filter((r) => r.kind === 'convert')).toEqual([]);
  });
});
