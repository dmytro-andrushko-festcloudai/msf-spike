import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_PAGE_BYTES } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PLATFORM_TENANT,
  ValidationError,
  createMockData,
} from './index';

const tmpState = () => join(mkdtempSync(join(tmpdir(), 'poc-data-')), 'state.json');
const readState = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const revCount = (p: string, storeId: string) =>
  Object.values<{ storeId: string }[]>(readState(p).pages)
    .filter((r) => r[0]?.storeId === storeId)
    .reduce((n, r) => n + r.length, 0);

const valid = (title: string) => ({
  content: [{ type: 'Text', props: { id: 'x', text: title } }],
  root: { props: { title } },
});

describe('mock data', () => {
  it('creates the state directory when it does not exist', async () => {
    const p = join(mkdtempSync(join(tmpdir(), 'poc-data-')), 'missing', 'state.json');
    const data = createMockData({ statePath: p });
    await data.stores.list('tenant-a');
    expect(readState(p).stores).toBeDefined();
  });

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
    expect((await d.stores.list('tenant-b')).map((s) => s.id).sort()).toEqual(['site-b4', 'store-b1', 'store-b2', 'store-b3']);
  });

  it("stores.get throws ForbiddenError for another tenant's store", async () => {
    await expect(createMockData().stores.get('tenant-b', 'store-a')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('stores.get throws NotFoundError for a missing store', async () => {
    await expect(createMockData().stores.get('tenant-a', 'zzz')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('stores.ownerOf returns the owning tenant and throws NotFoundError for a missing store', async () => {
    const d = createMockData();
    expect(await d.stores.ownerOf('store-a')).toBe('tenant-a');
    expect(await d.stores.ownerOf('store-b1')).toBe('tenant-b');
    expect(await d.stores.ownerOf('tpl-fashion')).toBe(PLATFORM_TENANT);
    await expect(d.stores.ownerOf('zzz')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('seeds 5 products in col-merch', async () => {
    expect(await createMockData().catalog.products('col-merch')).toHaveLength(5);
  });

  it('pages.saveDraft throws ValidationError and leaves the draft and revision count unchanged for invalid data', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const before = await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    const count = revCount(statePath, 'store-a');
    await expect(
      d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', { content: [{ type: 'Nope' }], root: { props: {} } }, 'editor'),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk')).toEqual(before);
    expect(revCount(statePath, 'store-a')).toBe(count);
  });

  it('pages.saveDraft rejects a page over MAX_PAGE_BYTES and changes nothing', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const before = await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    const count = revCount(statePath, 'store-a');
    const huge = {
      content: [{ type: 'Text', props: { id: 'big', text: 'x'.repeat(MAX_PAGE_BYTES) } }],
      root: { props: {} },
    };
    await expect(d.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', huge, 'editor')).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk')).toEqual(before);
    expect(revCount(statePath, 'store-a')).toBe(count);
  });

  it('publish.create fails on an invalid draft and leaves versions and the current version unchanged', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const versionsBefore = await d.publish.list('tenant-a', 'store-a');
    const published = await d.pages.getPublished('store-a', 'home', 'uk');
    const raw = readState(statePath);
    const key = Object.keys(raw.pages).find((k) => k.startsWith('store-a\u0000about'))!;
    raw.pages[key][raw.pages[key].length - 1].data = { content: [{ type: 'Nope', props: { id: 'z' } }], root: { props: {} } };
    writeFileSync(statePath, JSON.stringify(raw));
    await expect(d.publish.create('tenant-a', 'store-a')).rejects.toBeInstanceOf(ValidationError);
    expect(await d.publish.list('tenant-a', 'store-a')).toEqual(versionsBefore);
    expect(readState(statePath).versions['store-a'].currentId).toBe(published?.versionId);
    expect(await d.pages.getPublished('store-a', 'home', 'uk')).toEqual(published);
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

  it('cross-tenant calls on store-a all throw ForbiddenError and change nothing', async () => {
    const statePath = tmpState();
    const d = createMockData({ statePath });
    const versions = await d.publish.list('tenant-a', 'store-a');
    const v = versions[0]!;
    const before = readFileSync(statePath, 'utf8');
    const calls: [string, () => Promise<unknown>][] = [
      ['saveDraft', () => d.pages.saveDraft('tenant-b', 'store-a', 'home', 'uk', valid('x'), 'editor')],
      ['pages.list', () => d.pages.list('tenant-b', 'store-a')],
      ['getDraft', () => d.pages.getDraft('tenant-b', 'store-a', 'home', 'uk')],
      ['pages.create', () => d.pages.create('tenant-b', 'store-a', { slug: 'x', locale: 'uk', title: 't' })],
      ['pages.remove', () => d.pages.remove('tenant-b', 'store-a', 'about', 'uk')],
      ['publish.create', () => d.publish.create('tenant-b', 'store-a')],
      ['publish.rollback', () => d.publish.rollback('tenant-b', 'store-a', v.id)],
      ['publish.list', () => d.publish.list('tenant-b', 'store-a')],
      ['publish.current', () => d.publish.current('tenant-b', 'store-a')],
      ['stores.get', () => d.stores.get('tenant-b', 'store-a')],
      ['stores.remove', () => d.stores.remove('tenant-b', 'store-a')],
    ];
    for (const [name, call] of calls) {
      await expect(call(), name).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(readFileSync(statePath, 'utf8')).toBe(before);
    expect((await d.stores.get('tenant-a', 'store-a')).id).toBe('store-a');
    expect(await d.publish.list('tenant-a', 'store-a')).toEqual(versions);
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
    expect((await d.stores.listTemplates()).map((s) => s.id).sort()).toEqual(['tpl-blog', 'tpl-business', 'tpl-empty', 'tpl-event', 'tpl-fashion', 'tpl-grocery', 'tpl-landing']);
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
    expect(pages.map((p) => p.slug).sort()).toEqual(
      ['404', 'cart', 'checkout', 'contact', 'delivery', 'home', 'order', 'privacy', 'product', 'products', 'returns', 'terms'],
    );
    expect((await d.pages.getDraft('tenant-a', s.id, 'home', 'uk')).source).toBe('template');
  });

  it('stores.create takes a tier, shared by default; seeded stores and templates are shared', async () => {
    const d = createMockData();
    const base = { name: 'T', templateId: 'tpl-fashion' };
    expect((await d.stores.create('tenant-a', { ...base, subdomain: 'tier-d', tier: 'dedicated' })).tier).toBe('dedicated');
    expect((await d.stores.create('tenant-a', { ...base, subdomain: 'tier-s' })).tier).toBe('shared');
    expect((await d.stores.get('tenant-a', 'store-a')).tier).toBe('shared');
    expect((await d.stores.listTemplates()).every((t) => t.tier === 'shared')).toBe(true);
    expect((await d.stores.createTemplate(PLATFORM_TENANT, { name: 'B' })).tier).toBe('shared');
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
    const rev = await d.pages.create('tenant-a', 'store-a', { slug: 'news', locale: 'uk', title: 'News' });
    expect(rev.source).toBe('editor');
    // A new page arrives wearing the site's header and footer
    expect(rev.data.content.map((b) => b.type)).toEqual(['Stack', 'Stack']);
    expect(rev.data.root).toEqual({ props: { title: 'News' } });
    expect((await d.pages.list('tenant-a', 'store-a')).map((p) => p.slug)).toContain('news');
    expect(await d.pages.getPublished('store-a', 'news', 'uk')).toBeNull();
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
    expect((await d.pages.list('tenant-a', 'store-a')).find((p) => p.slug === 'about')?.status).toBe('removed');
    await expect(d.pages.getDraft('tenant-a', 'store-a', 'about', 'uk')).rejects.toBeInstanceOf(NotFoundError);
    expect(await d.pages.getPublished('store-a', 'about', 'uk')).not.toBeNull();
    await d.publish.create('tenant-a', 'store-a');
    expect(await d.pages.getPublished('store-a', 'about', 'uk')).toBeNull();
    expect((await d.pages.list('tenant-a', 'store-a')).map((p) => p.slug)).not.toContain('about');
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

describe('inherited object keys as ids', () => {
  const ids = ['__proto__', 'constructor', 'toString', 'hasOwnProperty'];

  it.each(ids)('%s is never found as a store, version list or published page', async (id) => {
    const d = createMockData();
    const t = 'tenant-a';
    const calls: [string, () => Promise<unknown>][] = [
      ['stores.get', () => d.stores.get(t, id)],
      ['stores.ownerOf', () => d.stores.ownerOf(id)],
      ['pages.list', () => d.pages.list(t, id)],
      ['pages.getDraft', () => d.pages.getDraft(t, id, 'home', 'uk')],
      ['pages.create', () => d.pages.create(t, id, { slug: 'x', locale: 'uk', title: 'x' })],
      ['publish.list', () => d.publish.list(t, id)],
      ['publish.current', () => d.publish.current(t, id)],
      ['publish.create', () => d.publish.create(t, id)],
      ['publish.rollback', () => d.publish.rollback(t, id, 'v')],
      ['stores.create', () => d.stores.create(t, { name: 'n', subdomain: 'sub', templateId: id })],
      ['stores.remove', () => d.stores.remove(t, id)],
    ];
    for (const [name, call] of calls) {
      await expect(call(), name).rejects.toBeInstanceOf(NotFoundError);
    }
    expect(await d.pages.getPublished(id, 'home', 'uk')).toBeNull();
    expect(await d.domains.resolve(`${id}.localhost`)).toBeNull();
    await expect(d.stores.saveAsTemplate(PLATFORM_TENANT, id, { name: 'n' })).rejects.toBeInstanceOf(NotFoundError);
  });

  describe('rename', () => {
    it('trims the name, bounds it to 1-100 characters and guards ownership', async () => {
      const data = createMockData();
      expect((await data.stores.rename('tenant-a', 'store-a', '  New name  ', 'user-a')).name).toBe('New name');
      expect(await data.stores.get('tenant-a', 'store-a')).toMatchObject({ name: 'New name', updatedBy: 'user-a' });
      await data.stores.rename('tenant-a', 'store-a', 'x'.repeat(100));
      for (const bad of ['', '   ', 'x'.repeat(101)]) {
        await expect(data.stores.rename('tenant-a', 'store-a', bad)).rejects.toBeInstanceOf(ValidationError);
      }
      await expect(data.stores.rename('tenant-b', 'store-a', 'N')).rejects.toBeInstanceOf(ForbiddenError);
      await expect(data.stores.rename('tenant-a', 'nope', 'N')).rejects.toBeInstanceOf(NotFoundError);
      await expect(data.stores.rename('tenant-a', 'tpl-fashion', 'N')).rejects.toBeInstanceOf(ForbiddenError);
      expect((await data.stores.rename(PLATFORM_TENANT, 'tpl-fashion', 'Tpl')).name).toBe('Tpl');
    });
  });

  describe('provisioning primitives', () => {
    const create = (data: ReturnType<typeof createMockData>, subdomain = 'shop-x') =>
      data.stores.create('tenant-a', { name: 'X', subdomain, templateId: 'tpl-fashion', skipClone: true });

    it('skipClone creates a store with no pages and no domain', async () => {
      const data = createMockData();
      const store = await create(data);
      expect(await data.pages.list('tenant-a', store.id)).toEqual([]);
      expect(await data.domains.resolve('shop-x.localhost')).toBeNull();
    });

    it('skipClone still validates the subdomain and rejects a taken one', async () => {
      const data = createMockData();
      await expect(create(data, 'Bad_Sub')).rejects.toBeInstanceOf(ValidationError);
      await expect(create(data, 'store-a')).rejects.toBeInstanceOf(ConflictError);
    });

    it('cloneTemplate copies the template pages and is a no-op when they exist', async () => {
      const data = createMockData();
      const store = await create(data);
      await data.stores.cloneTemplate('tenant-a', store.id, 'tpl-fashion');
      const pages = await data.pages.list('tenant-a', store.id);
      expect(pages.length).toBeGreaterThan(0);
      const home = await data.pages.getDraft('tenant-a', store.id, 'home', 'uk');
      await data.pages.saveDraft('tenant-a', store.id, 'home', 'uk', valid('Edited'), 'editor');
      await data.stores.cloneTemplate('tenant-a', store.id, 'tpl-fashion');
      const titles = (list: { slug: string; title: string }[]) => list.map((p) => [p.slug, p.title]);
      expect(titles(await data.pages.list('tenant-a', store.id))).toEqual(
        titles(pages.map((p) => (p.slug === 'home' ? { ...p, title: 'Edited' } : p))),
      );
      expect(home.source).toBe('template');
    });

    it('cloneTemplate guards ownership, template id and inherited keys', async () => {
      const data = createMockData();
      const store = await create(data);
      await expect(data.stores.cloneTemplate('tenant-b', store.id, 'tpl-fashion')).rejects.toBeInstanceOf(ForbiddenError);
      await expect(data.stores.cloneTemplate('tenant-a', '__proto__', 'tpl-fashion')).rejects.toBeInstanceOf(NotFoundError);
      for (const id of ['nope', 'store-a', '__proto__', 'constructor']) {
        await expect(data.stores.cloneTemplate('tenant-a', store.id, id)).rejects.toBeInstanceOf(NotFoundError);
      }
    });

    it('assignSubdomain registers the host, is idempotent and guards conflicts', async () => {
      const data = createMockData();
      const store = await create(data);
      await data.stores.assignSubdomain('tenant-a', store.id, 'shop-x');
      await data.stores.assignSubdomain('tenant-a', store.id, 'shop-x');
      expect(await data.domains.resolve('shop-x.localhost')).toEqual({ storeId: store.id, tenantId: 'tenant-a' });
      const other = await create(data, 'shop-y');
      await expect(data.stores.assignSubdomain('tenant-a', other.id, 'shop-x')).rejects.toBeInstanceOf(ConflictError);
      await expect(data.stores.assignSubdomain('tenant-a', other.id, 'Bad_Sub')).rejects.toBeInstanceOf(ValidationError);
      await expect(data.stores.assignSubdomain('tenant-b', other.id, 'shop-z')).rejects.toBeInstanceOf(ForbiddenError);
      await expect(data.stores.assignSubdomain('tenant-a', 'constructor', 'shop-z')).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});

describe('page status and version', () => {
  const statuses = async (d: ReturnType<typeof createMockData>, storeId: string, tenantId = 'tenant-a') =>
    Object.fromEntries(
      (await d.pages.list(tenantId, storeId)).map((p) => [p.slug, `${p.status}:${p.version}`]),
    );

  it('follows publish, edit, add, delete and rollback', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-a', { name: 'N', subdomain: 'status', templateId: 'tpl-fashion' }, 'user-a');
    const shopPages = ['products', 'product', 'cart', 'checkout', 'order', 'terms', 'privacy', 'returns'];
    const rest = (status: string) => Object.fromEntries([...shopPages, '404'].map((slug) => [slug, status]));
    expect(await statuses(d, s.id)).toEqual({
      ...rest('new:null'),
      home: 'new:null',
      delivery: 'new:null',
      contact: 'new:null',
    });

    const v1 = await d.publish.create('tenant-a', s.id, 'user-a');
    expect(v1.number).toBe(1);
    expect(await statuses(d, s.id)).toEqual({
      ...rest('published:1'),
      home: 'published:1',
      delivery: 'published:1',
      contact: 'published:1',
    });

    await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('edited'), 'editor', 'user-b');
    expect(await statuses(d, s.id)).toMatchObject({ home: 'changed:1', delivery: 'published:1' });

    await d.publish.create('tenant-a', s.id, 'user-a');
    expect(await statuses(d, s.id)).toMatchObject({ home: 'published:2', delivery: 'published:1' });

    await d.pages.create('tenant-a', s.id, { slug: 'news', locale: 'uk', title: 'News' }, 'user-c');
    await d.pages.remove('tenant-a', s.id, 'delivery', 'uk', 'user-a');
    const list = await d.pages.list('tenant-a', s.id);
    expect(list.map((p) => [p.slug, p.status])).toEqual([
      ['home', 'published'],
      ['contact', 'published'],
      ['404', 'published'],
      ...shopPages.map((slug) => [slug, 'published']),
      ['news', 'new'],
      ['delivery', 'removed'],
    ]);
    const versions = await d.publish.list('tenant-a', s.id);
    expect(list.find((p) => p.slug === 'delivery')).toMatchObject({ version: 1, updatedAt: versions[0]!.createdAt });
    expect(list.find((p) => p.slug === 'news')).toMatchObject({ version: null, updatedBy: 'user-c' });

    await d.publish.rollback('tenant-a', s.id, v1.id, 'user-a');
    expect(await statuses(d, s.id)).toMatchObject({ home: 'changed:1', delivery: 'removed:1', news: 'new:null' });
  });

  it('a page deleted and added again is new until published, then follows the new page', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-a', { name: 'N', subdomain: 'readd', templateId: 'tpl-fashion' }, 'user-a');
    await d.publish.create('tenant-a', s.id, 'user-a');

    await d.pages.remove('tenant-a', s.id, 'delivery', 'uk', 'user-a');
    await d.pages.create('tenant-a', s.id, { slug: 'delivery', locale: 'uk', title: 'About us' }, 'user-b');
    let about = (await d.pages.list('tenant-a', s.id)).filter((p) => p.slug === 'delivery');
    expect(about).toHaveLength(1);
    expect(about[0]).toMatchObject({ status: 'changed', version: 1, updatedBy: 'user-b' });

    await d.pages.remove('tenant-a', s.id, 'delivery', 'uk', 'user-a');
    await d.publish.create('tenant-a', s.id, 'user-a');
    expect((await d.pages.list('tenant-a', s.id)).map((p) => p.slug)).not.toContain('delivery');

    await d.pages.create('tenant-a', s.id, { slug: 'delivery', locale: 'uk', title: 'About us' }, 'user-b');
    expect(await statuses(d, s.id)).toMatchObject({ delivery: 'new:null', home: 'published:1' });
    await d.publish.create('tenant-a', s.id, 'user-a');
    expect(await statuses(d, s.id)).toMatchObject({ delivery: 'published:3', home: 'published:1' });
  });

  it('reports the latest revision time and author, the store owner for cloned pages', async () => {
    const d = createMockData();
    const s = await d.stores.create('tenant-a', { name: 'N', subdomain: 'authors', templateId: 'tpl-fashion' }, 'user-a');
    expect((await d.pages.list('tenant-a', s.id)).every((p) => p.updatedBy === 'user-a')).toBe(true);
    const rev = await d.pages.saveDraft('tenant-a', s.id, 'home', 'uk', valid('x'), 'editor', 'user-b');
    expect(rev.createdBy).toBe('user-b');
    const home = (await d.pages.list('tenant-a', s.id)).find((p) => p.slug === 'home');
    expect(home).toMatchObject({ updatedAt: rev.createdAt, updatedBy: 'user-b' });
  });

  it('a store that was never published lists every page new', async () => {
    expect(Object.values(await statuses(createMockData(), 'store-b3', 'tenant-b'))).toEqual(
      Array(13).fill('new:null'),
    );
  });

  it('seeds store-b1 with a draft that changes a published page', async () => {
    const pages = await createMockData().pages.list('tenant-b', 'store-b1');
    expect(pages.some((p) => p.status === 'changed')).toBe(true);
    expect(pages.every((p) => p.updatedBy === 'user-b')).toBe(true);
  });

  it('loads revisions saved without an author', async () => {
    const statePath = tmpState();
    const raw = readState((createMockData({ statePath }), statePath));
    for (const revs of Object.values<{ createdBy?: string }[]>(raw.pages)) for (const r of revs) delete r.createdBy;
    writeFileSync(statePath, JSON.stringify(raw));
    const home = (await createMockData({ statePath }).pages.list('tenant-a', 'store-a')).find((p) => p.slug === 'home');
    expect(home).toMatchObject({ status: 'published', version: 1 });
    expect(home?.updatedBy).toBeUndefined();
  });
});
