import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { validatePage, type PageData } from '@poc/block-schema';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import { pageKey, seedState, type State } from './seed';
import { PLATFORM_TENANT, type DataStore, type PageRecord, type Revision, type Store } from './types';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUBDOMAIN_RE = SLUG_RE;
const DEFAULT_LOCALE = 'uk';

// Ids come from callers; inherited keys such as __proto__ or constructor must never resolve to a record.
const own = <T>(map: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(map, key) ? map[key] : undefined;

const clone = <T>(v: T): T => structuredClone(v);

export function createMockData(opts: { statePath?: string } = {}): DataStore {
  const { statePath } = opts;
  let state: State = statePath && existsSync(/*turbopackIgnore: true*/ statePath) ? JSON.parse(readFileSync(/*turbopackIgnore: true*/ statePath, 'utf8')) : seedState();

  const save = () => {
    if (!statePath) return;
    const tmp = `${statePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(state));
    renameSync(tmp, statePath);
  };
  if (statePath && !existsSync(/*turbopackIgnore: true*/ statePath)) save();

  const reload = () => {
    if (statePath && existsSync(/*turbopackIgnore: true*/ statePath)) state = JSON.parse(readFileSync(/*turbopackIgnore: true*/ statePath, 'utf8'));
  };

  // Methods are synchronous inside, so reload-run-save cannot interleave within one process.
  const read = async <T>(fn: () => T): Promise<T> => {
    reload();
    return clone(fn());
  };
  const write = async <T>(fn: () => T): Promise<T> => {
    reload();
    const result = clone(fn());
    save();
    return result;
  };

  const getStore = (storeId: string): Store => {
    const s = own(state.stores, storeId);
    if (!s) throw new NotFoundError(`Store ${storeId} not found`);
    return s;
  };

  const assertOwner = (tenantId: string, storeId: string): Store => {
    const s = getStore(storeId);
    if (s.tenantId !== tenantId) throw new ForbiddenError(`Store ${storeId} belongs to another tenant`);
    return s;
  };

  const assertPlatform = (tenantId: string) => {
    if (tenantId !== PLATFORM_TENANT) throw new ForbiddenError('Only the platform tenant can manage templates');
  };

  const latest = (storeId: string, slug: string, locale: string): Revision => {
    const revs = state.pages[pageKey(storeId, slug, locale)];
    const rev = revs?.[revs.length - 1];
    if (!rev) throw new NotFoundError(`Page ${slug}/${locale} not found`);
    return rev;
  };

  const storePages = (storeId: string): Revision[] =>
    Object.values(state.pages)
      .map((revs) => revs[revs.length - 1])
      .filter((r): r is Revision => !!r && r.storeId === storeId);

  const newRevision = (storeId: string, slug: string, locale: string, data: PageData, source: Revision['source']) => {
    const rev: Revision = {
      id: crypto.randomUUID(),
      storeId,
      slug,
      locale,
      data,
      source,
      createdAt: new Date().toISOString(),
    };
    const key = pageKey(storeId, slug, locale);
    (state.pages[key] ??= []).push(rev);
    return rev;
  };

  const newStoreRecord = (tenantId: string, name: string, isTemplate: boolean, subdomain: string, from?: Store): Store => {
    const store: Store = {
      id: crypto.randomUUID(),
      tenantId,
      name,
      isTemplate,
      subdomain,
      theme: from ? { ...from.theme } : {},
      locales: from ? [...from.locales] : [DEFAULT_LOCALE],
      collectionId: from ? from.collectionId : 'col-demo',
    };
    state.stores[store.id] = store;
    state.versions[store.id] = { list: [], currentId: null };
    return store;
  };

  const copyTemplatePages = (storeId: string, templateId: string) => {
    for (const rev of storePages(templateId)) {
      if (state.pages[pageKey(storeId, rev.slug, rev.locale)]) continue;
      newRevision(storeId, rev.slug, rev.locale, clone(rev.data), 'template');
    }
  };

  return {
    domains: {
      resolve: (host) =>
        read(() => {
          const store = Object.values(state.stores).find(
            (s) => !s.isTemplate && s.subdomain && `${s.subdomain}.localhost` === host,
          );
          return store ? { storeId: store.id, tenantId: store.tenantId } : null;
        }),
    },

    stores: {
      list: (tenantId) => read(() => Object.values(state.stores).filter((s) => s.tenantId === tenantId)),
      get: (tenantId, storeId) => read(() => assertOwner(tenantId, storeId)),
      ownerOf: (storeId) => read(() => getStore(storeId).tenantId),
      listTemplates: () => read(() => Object.values(state.stores).filter((s) => s.isTemplate)),

      create: (tenantId, i) =>
        write(() => {
          if (!SUBDOMAIN_RE.test(i.subdomain)) throw new ValidationError('Invalid subdomain');
          const template = own(state.stores, i.templateId);
          if (!template?.isTemplate) throw new NotFoundError(`Template ${i.templateId} not found`);
          if (Object.values(state.stores).some((s) => s.subdomain === i.subdomain)) {
            throw new ConflictError(`Subdomain ${i.subdomain} is taken`);
          }
          const store = newStoreRecord(tenantId, i.name, false, i.skipClone ? '' : i.subdomain, template);
          if (!i.skipClone) copyTemplatePages(store.id, template.id);
          return store;
        }),

      cloneTemplate: (tenantId, storeId, templateId) =>
        write(() => {
          assertOwner(tenantId, storeId);
          const template = own(state.stores, templateId);
          if (!template?.isTemplate) throw new NotFoundError(`Template ${templateId} not found`);
          copyTemplatePages(storeId, template.id);
        }),

      assignSubdomain: (tenantId, storeId, subdomain) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (!SUBDOMAIN_RE.test(subdomain)) throw new ValidationError('Invalid subdomain');
          if (Object.values(state.stores).some((s) => s.id !== storeId && s.subdomain === subdomain)) {
            throw new ConflictError(`Subdomain ${subdomain} is taken`);
          }
          store.subdomain = subdomain;
        }),

      remove: (tenantId, storeId) =>
        write(() => {
          assertOwner(tenantId, storeId);
          delete state.stores[storeId];
          delete state.versions[storeId];
          for (const key of Object.keys(state.pages)) {
            if (state.pages[key]?.[0]?.storeId === storeId) delete state.pages[key];
          }
        }),

      createTemplate: (tenantId, i) =>
        write(() => {
          assertPlatform(tenantId);
          const tpl = newStoreRecord(PLATFORM_TENANT, i.name, true, '');
          newRevision(tpl.id, 'home', DEFAULT_LOCALE, { content: [], root: { props: { title: i.name } } }, 'template');
          return tpl;
        }),

      saveAsTemplate: (tenantId, storeId, i) =>
        write(() => {
          assertPlatform(tenantId);
          const source = getStore(storeId);
          const tpl = newStoreRecord(PLATFORM_TENANT, i.name, true, '', source);
          for (const rev of storePages(storeId)) {
            newRevision(tpl.id, rev.slug, rev.locale, clone(rev.data), 'template');
          }
          return tpl;
        }),
    },

    pages: {
      create: (tenantId, storeId, i) =>
        write(() => {
          assertOwner(tenantId, storeId);
          if (!SLUG_RE.test(i.slug) || i.slug.length > 60 || i.slug === 'api') {
            throw new ValidationError(`Invalid slug "${i.slug}"`);
          }
          if (state.pages[pageKey(storeId, i.slug, i.locale)]) {
            throw new ConflictError(`Page ${i.slug}/${i.locale} already exists`);
          }
          return newRevision(storeId, i.slug, i.locale, { content: [], root: { props: { title: i.title } } }, 'editor');
        }),

      remove: (tenantId, storeId, slug, locale) =>
        write(() => {
          assertOwner(tenantId, storeId);
          if (slug === 'home') throw new ValidationError('The home page cannot be removed');
          latest(storeId, slug, locale);
          delete state.pages[pageKey(storeId, slug, locale)];
        }),

      list: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return storePages(storeId).map(
            (r): PageRecord => ({ slug: r.slug, locale: r.locale, title: r.data.root.props.title ?? r.slug }),
          );
        }),

      getDraft: (tenantId, storeId, slug, locale) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return latest(storeId, slug, locale);
        }),

      saveDraft: (tenantId, storeId, slug, locale, data, source) =>
        write(() => {
          assertOwner(tenantId, storeId);
          latest(storeId, slug, locale);
          const result = validatePage(data);
          if (!result.ok) throw new ValidationError('Invalid page data', result.issues);
          return newRevision(storeId, slug, locale, result.data, source);
        }),

      getPublished: (storeId, slug, locale) =>
        read(() => {
          const v = own(state.versions, storeId);
          const version = v?.list.find((x) => x.id === v.currentId);
          const page = version?.pages.find((p) => p.slug === slug && p.locale === locale);
          return version && page ? { data: page.data, theme: version.theme, versionId: version.id } : null;
        }),
    },

    publish: {
      create: (tenantId, storeId) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const pages = storePages(storeId).map((r) => {
            const result = validatePage(r.data);
            if (!result.ok) throw new ValidationError(`Page ${r.slug}/${r.locale} is invalid`, result.issues);
            return { slug: r.slug, locale: r.locale, data: result.data };
          });
          const version = {
            id: crypto.randomUUID(),
            storeId,
            createdAt: new Date().toISOString(),
            pages,
            theme: { ...store.theme },
          };
          const v = (state.versions[storeId] ??= { list: [], currentId: null });
          v.list.push(version);
          v.currentId = version.id;
          return version;
        }),

      rollback: (tenantId, storeId, versionId) =>
        write(() => {
          assertOwner(tenantId, storeId);
          const v = own(state.versions, storeId);
          if (!v?.list.some((x) => x.id === versionId)) throw new NotFoundError(`Version ${versionId} not found`);
          v.currentId = versionId;
        }),

      list: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return [...(own(state.versions, storeId)?.list ?? [])].reverse();
        }),
    },

    catalog: {
      products: (collectionId) => read(() => state.products.filter((p) => p.collectionId === collectionId)),
    },
  };
}
