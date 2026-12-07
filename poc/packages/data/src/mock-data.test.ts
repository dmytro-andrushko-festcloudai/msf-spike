import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PLATFORM_TENANT,
  ValidationError,
  createMockData,
} from './index';

const valid = (title: string) => ({
  content: [{ type: 'RichText', props: { id: 'x', body: title } }],
  root: { props: { title } },
});

describe('mock data', () => {
  it('resolve returns null for an unknown host', async () => {
    expect(await createMockData().domains.resolve('nope.localhost')).toBeNull();
  });

  it('resolve finds a seeded store', async () => {
    expect(await createMockData().domains.resolve('store-a.localhost')).toEqual({
      storeId: 'store-a',
      tenantId: 'tenant-a',
    });
  });

  it("stores.list returns only the tenant's stores", async () => {
    const d = createMockData();
    expect((await d.stores.list('tenant-a')).map((s) => s.id)).toEqual(['store-a']);
    expect((await d.stores.list('tenant-b')).map((s) => s.id).sort()).toEqual(['store-b1', 'store-b2']);
  });

  it("stores.get throws ForbiddenError for another tenant's store", async () => {
    await expect(createMockData().stores.get('tenant-b', 'store-a')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('stores.get throws NotFoundError for a missing store', async () => {
    await expect(createMockData().stores.get('tenant-a', 'zzz')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('seeds 24 products in col-demo', async () => {
    expect(await createMockData().catalog.products('col-demo')).toHaveLength(24);
  });

  it('pages.saveDraft throws ValidationError and leaves the draft unchanged for invalid data', async () => {
    const d = createMockData();
    const before = await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    await expect(
      d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', { content: [{ type: 'Nope' }], root: { props: {} } }, 'editor'),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk')).toEqual(before);
  });

  it('pages.saveDraft on a missing page throws NotFoundError', async () => {
    await expect(
      createMockData().pages.saveDraft('tenant-a', 'store-a', 'zzz', 'uk', valid('t'), 'editor'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('getPublished returns null before any publish', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-a', { name: 'N', subdomain: 'fresh', templateId: 'tpl-fashion' });
    expect(await d.pages.getPublished(s.id, 'home', 'uk')).toBeNull();
  });

  it('after publish, getPublished returns the snapshot, and a later saveDraft does not change it', async () => {
    const d = createMockData();
    await d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', valid('one'), 'editor');
    const v = await d.publish.create('tenant-a', 'store-a');
    await d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', valid('two'), 'editor');
    const pub = await d.pages.getPublished('store-a', 'home', 'uk');
    expect(pub?.versionId).toBe(v.id);
    expect(pub?.data.root.props.title).toBe('one');
  });

  it('publish.create accepts an empty draft page', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-a', { name: 'N', subdomain: 'inv', templateId: 'tpl-fashion' });
    await d.pages.create('tenant-a', s.id, { slug: 'empty', locale: 'uk', title: 'E' });
    await expect(d.publish.create('tenant-a', s.id)).resolves.toBeDefined();
  });

  it("rollback restores an older version's content", async () => {
    const d = createMockData();
    await d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', valid('one'), 'editor');
    const v1 = await d.publish.create('tenant-a', 'store-a');
    await d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', valid('two'), 'editor');
    await d.publish.create('tenant-a', 'store-a');
    expect((await d.pages.getPublished('store-a', 'home', 'uk'))?.data.root.props.title).toBe('two');
    await d.publish.rollback('tenant-a', 'store-a', v1.id);
    expect((await d.pages.getPublished('store-a', 'home', 'uk'))?.data.root.props.title).toBe('one');
    expect((await d.publish.list('tenant-a', 'store-a')).length).toBeGreaterThanOrEqual(2);
  });

  it('two stores with the same slug "home" keep separate content', async () => {
    const d = createMockData();
    await d.pages.saveDraft('tenant-b', 'store-b1', 'home', 'uk', valid('b1'), 'editor');
    await d.pages.saveDraft('tenant-b', 'store-b2', 'home', 'uk', valid('b2'), 'editor');
    expect((await d.pages.getDraft('tenant-b', 'store-b1', 'home', 'uk')).data.root.props.title).toBe('b1');
    expect((await d.pages.getDraft('tenant-b', 'store-b2', 'home', 'uk')).data.root.props.title).toBe('b2');
  });

  it('platform tenant can read and edit templates; tenant-a cannot get a template draft', async () => {
    const d = createMockData();
    await d.pages.saveDraft(PLATFORM_TENANT, 'tpl-fashion', 'home', 'uk', valid('t'), 'editor');
    expect((await d.pages.getDraft(PLATFORM_TENANT, 'tpl-fashion', 'home', 'uk')).data.root.props.title).toBe('t');
    await expect(d.pages.getDraft('tenant-a', 'tpl-fashion', 'home', 'uk')).rejects.toBeInstanceOf(ForbiddenError);
    expect((await d.stores.listTemplates()).map((s) => s.id).sort()).toEqual(['tpl-fashion', 'tpl-grocery']);
  });

  it('state survives re-creation with the same statePath', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-data-')), 'state.json');
    const d1 = createMockData({ statePath });
    await d1.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', valid('kept'), 'editor');
    const d2 = createMockData({ statePath });
    expect((await d2.pages.getDraft('tenant-a', 'store-a', 'home', 'uk')).data.root.props.title).toBe('kept');
  });

  it('two instances on one statePath see each other changes', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-data-')), 'state.json');
    const d1 = createMockData({ statePath });
    const d2 = createMockData({ statePath });
    await d1.stores.create('tenant-a', { name: 'N', subdomain: 'shared', templateId: 'tpl-fashion' });
    expect(await d2.domains.resolve('shared.localhost')).not.toBeNull();
  });

  it('stores.create clones template pages as source "template" and registers <subdomain>.localhost', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-a', { name: 'N', subdomain: 'newshop', templateId: 'tpl-fashion' });
    expect(s.isTemplate).toBe(false);
    expect(s.tenantId).toBe('tenant-a');
    expect(await d.domains.resolve('newshop.localhost')).toEqual({ storeId: s.id, tenantId: 'tenant-a' });
    const pages = await d.pages.list('tenant-a', s.id);
    expect(pages.map((p) => p.slug).sort()).toEqual(['about', 'catalog', 'contact', 'home']);
    expect((await d.pages.getDraft('tenant-a', s.id, 'home', 'uk')).source).toBe('template');
  });

  it('create rejects a duplicate subdomain', async () => {
    const d = createMockData();
    await expect(
      d.stores.create('tenant-b', { name: 'N', subdomain: 'store-a', templateId: 'tpl-fashion' }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('stores.remove deletes the store and its domain', async () => {
    const d = createMockData();
    await d.stores.remove('tenant-a', 'store-a');
    expect(await d.domains.resolve('store-a.localhost')).toBeNull();
    await expect(d.stores.get('tenant-a', 'store-a')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('pages.create adds an empty draft that appears in pages.list but not in getPublished', async () => {
    const d = createMockData();
    const rev = await d.pages.create('tenant-a', 'store-a', { slug: 'delivery', locale: 'uk', title: 'Доставка' });
    expect(rev.source).toBe('editor');
    expect(rev.data).toEqual({ content: [], root: { props: { title: 'Доставка' } } });
    expect((await d.pages.list('tenant-a', 'store-a')).map((p) => p.slug)).toContain('delivery');
    expect(await d.pages.getPublished('store-a', 'delivery', 'uk')).toBeNull();
  });

  it('pages.create rejects bad and duplicate slugs and changes nothing', async () => {
    const d = createMockData();
    const before = await d.pages.list('tenant-a', 'store-a');
    for (const slug of ['../x', 'About', 'a b', '', 'api', 'a'.repeat(61)]) {
      await expect(d.pages.create('tenant-a', 'store-a', { slug, locale: 'uk', title: 't' })).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
    await expect(d.pages.create('tenant-a', 'store-a', { slug: 'about', locale: 'uk', title: 't' })).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(await d.pages.list('tenant-a', 'store-a')).toEqual(before);
  });

  it('pages.remove rejects "home"', async () => {
    await expect(createMockData().pages.remove('tenant-a', 'store-a', 'home', 'uk')).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('a removed page stays public until the next publish and is gone after it', async () => {
    const d = createMockData();
    await d.pages.remove('tenant-a', 'store-a', 'about', 'uk');
    expect((await d.pages.list('tenant-a', 'store-a')).map((p) => p.slug)).not.toContain('about');
    await expect(d.pages.getDraft('tenant-a', 'store-a', 'about', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    expect(await d.pages.getPublished('store-a', 'about', 'uk')).not.toBeNull();
    await d.publish.create('tenant-a', 'store-a');
    expect(await d.pages.getPublished('store-a', 'about', 'uk')).toBeNull();
  });

  it("a tenant cannot create or remove pages in another tenant's store", async () => {
    const d = createMockData();
    await expect(d.pages.create('tenant-b', 'store-a', { slug: 'x', locale: 'uk', title: 't' })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(d.pages.remove('tenant-b', 'store-a', 'about', 'uk')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('saveAsTemplate copies drafts so later edits of the store do not change the template', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-a', { name: 'N', subdomain: 'src', templateId: 'tpl-fashion' });
    await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('before'), 'editor');
    const tpl = await d.stores.saveAsTemplate(PLATFORM_TENANT, s.id, { name: 'T' });
    expect(tpl.isTemplate).toBe(true);
    expect(tpl.tenantId).toBe(PLATFORM_TENANT);
    await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('after'), 'editor');
    expect((await d.pages.getDraft(PLATFORM_TENANT, tpl.id, 'home', 'uk')).data.root.props.title).toBe('before');
    expect((await d.stores.listTemplates()).map((t) => t.id)).toContain(tpl.id);
  });

  it('createTemplate makes a template with a single empty home page', async () => {
    const d = createMockData();
    const tpl = await d.stores.createTemplate(PLATFORM_TENANT, { name: 'Blank' });
    expect(tpl.isTemplate).toBe(true);
    const pages = await d.pages.list(PLATFORM_TENANT, tpl.id);
    expect(pages.map((p) => p.slug)).toEqual(['home']);
    expect((await d.pages.getDraft(PLATFORM_TENANT, tpl.id, 'home', 'uk')).data.content).toEqual([]);
  });

  it('a tenant token gets ForbiddenError from createTemplate and saveAsTemplate', async () => {
    const d = createMockData();
    await expect(d.stores.createTemplate('tenant-a', { name: 'x' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(d.stores.saveAsTemplate('tenant-a', 'store-a', { name: 'x' })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
