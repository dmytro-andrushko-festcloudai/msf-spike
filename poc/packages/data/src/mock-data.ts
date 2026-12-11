import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { validatePage, type PageData } from '@msf/block-schema';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import { formatVersion, summarizeStore } from './history';
import { MOCK_CATALOGS, mockProducts } from './mock-catalogs';
import { convertRun, newRun, publishRun, restoreRun, runsOf, runsWhere, settingsRun, themeRun } from './runs';
import { parseSettingsPatch, settingsOrDefault } from './settings-rules';
import { MAX_THEME_KEYS, themeEntryError } from '@msf/block-schema';
import {
  contactData,
  deliveryData,
  pageKey,
  SEED_ACTOR,
  SEED_CATALOGS,
  seedState,
  templateSlugs,
  type PageFrame,
  type State,
} from './seed';
import {
  adminProduct,
  applyPatch,
  connectedCatalogs,
  freeId,
  listProducts,
  nextOwnSku,
  parseIds,
  parseNewProduct,
  parseOrderInput,
  syncRows,
  takenSkus,
} from './shop';
import {
  PLATFORM_TENANT,
  SYSTEM_ACTOR,
  TIERS,
  type AdminProduct,
  type DataStore,
  type Order,
  type PageSummary,
  type PublishOptions,
  type PublishVersion,
  type Revision,
  type RevisionSummary,
  type RunRecord,
  type ServeType,
  type Store,
  type StoreProduct,
  type Tier,
  type VersionDiff,
} from './types';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUBDOMAIN_RE = SLUG_RE;
// Routes of the storefront that a page slug must not shadow.
const RESERVED_SLUGS: ReadonlySet<string> = new Set(['api', 'cart', 'p']);
const DEFAULT_LOCALE = 'uk';
const MAX_STORE_NAME = 100;
const STATIC_ON_EDGE = 'A static site runs on the static edge';

const assertTierFits = (serveType: ServeType, tier: Tier) => {
  if (serveType === 'static' && tier !== 'shared') throw new ValidationError('A static site has no dedicated pool');
};

// Ids come from callers; inherited keys such as __proto__ or constructor must never resolve to a record.
const own = <T>(map: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(map, key) ? map[key] : undefined;

const clone = <T>(v: T): T => structuredClone(v);

/**
 * The revision a version took for a page, for versions published before they recorded it: the newest revision
 * with the same data made by then, else the oldest with the same data.
 */
function matchRevision(revs: Revision[], at: string, data: PageData): Revision | undefined {
  const same = revs.filter((r) => isDeepStrictEqual(r.data, data));
  return [...same].reverse().find((r) => r.createdAt <= at) ?? same[0];
}

function addMissingTemplates(state: State, ids: string[]): void {
  const missing = ids.filter((id) => !own(state.stores, id));
  if (missing.length === 0) return;
  const seed = seedState();
  for (const id of missing) {
    state.stores[id] = seed.stores[id]!;
    state.versions[id] = seed.versions[id]!;
    for (const [key, revisions] of Object.entries(seed.pages)) {
      if (key.startsWith(`${id}\u0000`)) state.pages[key] = revisions;
    }
  }
}

const DEMO_CATALOGS: Record<string, string> = { 'col-demo': 'col-merch', 'col-coffee': 'col-drinks' };

// The numbered demo products are gone; whatever sold them moves to a catalog that exists.
function dropDemoCatalogs(state: State): void {
  const demo = (id: string) => Object.hasOwn(DEMO_CATALOGS, id);
  if (!state.catalogs.some((c) => demo(c.id)) && !state.products.some((p) => demo(p.collectionId))) return;
  const seeded = seedState().stores;
  for (const store of Object.values(state.stores)) {
    const next = DEMO_CATALOGS[store.collectionId];
    if (next) store.collectionId = seeded[store.id]?.collectionId ?? next;
    const move = (data: PageData): PageData =>
      JSON.parse(
        JSON.stringify(data).replace(/"collectionId":"(col-demo|col-coffee)"/g, (_, id: string) =>
          `"collectionId":"${store.collectionId || DEMO_CATALOGS[id]}"`,
        ),
      );
    for (const [key, revisions] of Object.entries(state.pages)) {
      if (key.startsWith(`${store.id}\u0000`)) for (const r of revisions) r.data = move(r.data);
    }
    for (const version of own(state.versions, store.id)?.list ?? []) for (const page of version.pages) page.data = move(page.data);
  }
  state.catalogs = state.catalogs.filter((c) => !Object.hasOwn(DEMO_CATALOGS, c.id));
  state.products = state.products.filter((p) => !Object.hasOwn(DEMO_CATALOGS, p.collectionId));
}

// Seeded templates nobody has edited follow the current starting page set.
function refreshSeedTemplates(state: State): void {
  const stale = ['tpl-fashion', 'tpl-grocery', 'tpl-business', 'tpl-empty'].filter((id) => {
    if (!own(state.stores, id)) return false;
    const keys = Object.keys(state.pages).filter((key) => key.startsWith(`${id}\u0000`));
    const revisions = keys.flatMap((key) => state.pages[key]!);
    if (revisions.some((r) => r.createdBy !== SEED_ACTOR) || keys.some((key) => Object.hasOwn(state.deletedPages, key))) return false;
    if (id === 'tpl-empty') return revisions.some((r) => r.data.content.length > 0);
    const slugs = keys.map((key) => key.split('\u0000')[1]).sort();
    return !isDeepStrictEqual(slugs, [...templateSlugs(id)].sort());
  });
  if (stale.length === 0) return;
  const seed = seedState();
  for (const id of stale) {
    for (const key of Object.keys(state.pages)) if (key.startsWith(`${id}\u0000`)) delete state.pages[key];
    for (const [key, revisions] of Object.entries(seed.pages)) {
      // Reads reload without saving, so these ids must come out the same on every load.
      if (key.startsWith(`${id}\u0000`)) state.pages[key] = revisions.map((r) => ({ ...r, id: `seed-${id}-${r.slug}-${r.number}` }));
    }
  }
}

function syncProducts(state: State): void {
  for (const store of Object.values(state.stores)) {
    const rows = syncRows(store, own(state.storeProducts, store.id) ?? [], state.products, own(state.retiredProducts, store.id));
    if (rows.length) state.storeProducts[store.id] = rows;
    else delete state.storeProducts[store.id];
  }
}

/** Shared content by `tenant\0product` and site overrides by `store\0product`, as written before `storeProducts`. */
type LegacyProducts = {
  content?: Record<string, Pick<StoreProduct, 'title' | 'description' | 'imageUrl'>>;
  overrides?: Record<string, Pick<StoreProduct, 'title' | 'description' | 'hidden'>>;
};

function mergeLegacyProducts(state: State & LegacyProducts): void {
  const { content = {}, overrides = {} } = state;
  for (const store of Object.values(state.stores)) {
    const connected = connectedCatalogs(store);
    const ids = new Set(state.products.filter((p) => connected.includes(p.collectionId)).map((p) => p.id));
    // A site whose shop is off has no catalog, yet keeps what it changed.
    for (const key of Object.keys(overrides)) {
      const [storeId, productId] = key.split('\u0000');
      if (storeId === store.id) ids.add(productId!);
    }
    for (const id of ids) {
      const shared = own(content, `${store.tenantId}\u0000${id}`);
      const site = own(overrides, `${store.id}\u0000${id}`);
      if (!shared && !site) continue;
      (state.storeProducts[store.id] ??= []).push({
        id,
        storeId: store.id,
        platformProductId: id,
        ...shared,
        ...site,
        hidden: site?.hidden === true,
      });
    }
  }
  delete state.content;
  delete state.overrides;
}

// State files written before stores and versions carried authors and numbers, before the run journal, tiers,
// serve types or revision numbers still load.
function normalize(state: State): State {
  // State written before shop support existed also lacks the server templates without a shop.
  const beforeShopSupport = Object.values(state.stores).some((s) => s.supportsShop === undefined);
  for (const s of Object.values(state.stores)) {
    s.updatedAt ??= new Date(0).toISOString();
    s.updatedBy ??= SYSTEM_ACTOR;
    s.draftChangedAt ??= s.updatedAt;
    s.tier ??= 'shared';
    s.serveType ??= 'dynamic';
    s.supportsShop ??= s.serveType === 'dynamic' && s.collectionId !== '';
    s.settings = settingsOrDefault(s.settings);
  }
  state.deletedPages ??= {};
  for (const revs of Object.values(state.pages)) {
    // The list is append-only, so its order is creation order, and the head must keep the largest number.
    revs.forEach((r, i) => {
      r.number ??= i + 1;
      r.status ??= 'draft';
    });
  }
  for (const v of Object.values(state.versions)) {
    v.list.forEach((x, i) => {
      x.number ??= i + 1;
      x.createdBy ??= SYSTEM_ACTOR;
      x.settings = settingsOrDefault(x.settings);
      for (const p of x.pages) {
        const revs = own(state.pages, pageKey(x.storeId, p.slug, p.locale)) ?? [];
        const rev = p.revisionId === undefined ? matchRevision(revs, x.createdAt, p.data) : revs.find((r) => r.id === p.revisionId);
        if (!rev) continue;
        p.revisionId = rev.id;
        rev.status = 'provision';
      }
    });
  }
  if (beforeShopSupport) addMissingTemplates(state, ['tpl-blog', 'tpl-event']);
  state.catalogs ??= SEED_CATALOGS.map((c) => ({ ...c }));
  state.storeProducts ??= {};
  state.retiredProducts ??= {};
  state.orders ??= [];
  dropDemoCatalogs(state);
  refreshSeedTemplates(state);
  for (const p of state.products) {
    p.sku ??= p.id;
    p.description ??= '';
  }
  for (const c of MOCK_CATALOGS) {
    if (!state.catalogs.some((x) => x.id === c.id)) state.catalogs.push({ ...c });
    if (!state.products.some((p) => p.collectionId === c.id)) state.products.push(...mockProducts(c.id));
  }
  mergeLegacyProducts(state);
  syncProducts(state);
  if (!state.runs) {
    state.runs = {};
    for (const [storeId, v] of Object.entries(state.versions)) {
      const store = own(state.stores, storeId);
      if (!store) continue;
      // Reads reload without saving, so these ids must come out the same on every load.
      for (const x of v.list) {
        const id = `run-${x.id}`;
        state.runs[id] = publishRun(store.tenantId, storeId, 'publish', x.createdBy, x.createdAt, { versionId: x.id }, id);
      }
    }
  }
  return state;
}

const parse = (path: string): State => normalize(JSON.parse(readFileSync(/*turbopackIgnore: true*/ path, 'utf8')));

export function createMockData(opts: { statePath?: string } = {}): DataStore {
  const { statePath } = opts;
  let state: State = statePath && existsSync(/*turbopackIgnore: true*/ statePath) ? parse(statePath) : normalize(seedState());

  const save = () => {
    if (!statePath) return;
    const tmp = `${statePath}.${process.pid}.tmp`;
    mkdirSync(dirname(statePath), { recursive: true });
    writeFileSync(tmp, JSON.stringify(state));
    renameSync(tmp, statePath);
  };
  if (statePath && !existsSync(/*turbopackIgnore: true*/ statePath)) save();

  const reload = () => {
    if (statePath && existsSync(/*turbopackIgnore: true*/ statePath)) state = parse(statePath);
  };

  // Methods are synchronous inside, so reload-run-save cannot interleave within one process.
  const read = async <T>(fn: () => T): Promise<T> => {
    reload();
    return clone(fn());
  };
  const write = async <T>(fn: () => T): Promise<T> => {
    reload();
    const value = fn();
    syncProducts(state);
    const result = clone(value);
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

  const getRun = (tenantId: string, runId: string): RunRecord => {
    const run = own(state.runs, runId);
    if (!run) throw new NotFoundError(`Run ${runId} not found`);
    if (run.tenantId !== tenantId) throw new ForbiddenError(`Run ${runId} belongs to another tenant`);
    return run;
  };

  const addRun = (run: RunRecord) => {
    state.runs[run.id] = run;
    return run;
  };

  const touch = (store: Store, actor: string, draft: boolean, at = new Date().toISOString()) => {
    store.updatedAt = at;
    store.updatedBy = actor;
    if (draft) store.draftChangedAt = at;
  };

  const publishVersion = (
    tenantId: string,
    storeId: string,
    actor: string,
    opts: NonNullable<Parameters<DataStore['publish']['create']>[3]>,
  ): PublishVersion => {
    const store = assertOwner(tenantId, storeId);
    const inRun = opts.inRun === undefined ? undefined : getRun(tenantId, opts.inRun);
    const live = liveVersion(storeId);
    const heads = storePages(storeId);
    const chosen = opts.pages && new Set(opts.pages.map((p) => pageKey(storeId, p.slug, p.locale)));
    if (chosen) {
      if (chosen.size === 0 && opts.theme === false && opts.settings === false) throw new ValidationError('Nothing to publish');
      for (const key of chosen) {
        const [, slug, locale] = key.split('\u0000');
        if (!draftRevisions(key) && !(live && pageIn(live, slug!, locale!))) {
          throw new ValidationError(`Page ${slug}/${locale} not found`);
        }
      }
    }
    const isChosen = (slug: string, locale: string) => !chosen || chosen.has(pageKey(storeId, slug, locale));
    const taken: Revision[] = [];
    const pages: PublishVersion['pages'] = [];
    for (const r of heads) {
      if (isChosen(r.slug, r.locale)) {
        const result = validatePage(r.data);
        if (!result.ok) throw new ValidationError(`Page ${r.slug}/${r.locale} is invalid`, result.issues);
        pages.push({ slug: r.slug, locale: r.locale, data: result.data, revisionId: r.id });
        taken.push(r);
      } else {
        const carried = live && pageIn(live, r.slug, r.locale);
        if (carried) pages.push(clone(carried));
      }
    }
    for (const p of live?.pages ?? []) {
      if (!draftRevisions(pageKey(storeId, p.slug, p.locale)) && !isChosen(p.slug, p.locale)) pages.push(clone(p));
    }
    for (const r of taken) r.status = 'provision';
    const v = (state.versions[storeId] ??= { list: [], currentId: null });
    if (chosen && pages.length === 0) throw new ValidationError('Nothing to publish');
    const version = {
      id: crypto.randomUUID(),
      storeId,
      number: v.list.reduce((m, x) => Math.max(m, x.number), 0) + 1,
      createdAt: new Date().toISOString(),
      createdBy: actor,
      pages,
      theme: { ...(opts.theme === false && live ? live.theme : store.theme) },
      settings: clone(opts.settings === false && live ? live.settings : store.settings),
      ...(v.currentId === null ? {} : { basedOnId: v.currentId }),
    };
    v.list.push(version);
    v.currentId = version.id;
    touch(store, actor, false, version.createdAt);
    if (inRun) inRun.versionId = version.id;
    else addRun(publishRun(tenantId, storeId, 'publish', actor, version.createdAt, { versionId: version.id }));
    return version;
  };

  const liveData = (storeId: string, slug: string, locale: string) => {
    const live = liveVersion(storeId);
    return live && pageIn(live, slug, locale)?.data;
  };

  // Adds what a shop cannot do without and returns the pages that are safe to publish right away.
  const ensureShopPages = (store: Store, actor: string) => {
    let added = false;
    const publishable: { slug: string; locale: string }[] = [];
    for (const locale of store.locales) {
      const home = draftRevisions(pageKey(store.id, 'home', locale))?.at(-1);
      const frame = (slug: string): PageFrame => {
        const blocks = (type: 'Header' | 'Footer') =>
          (home?.data.content ?? [])
            .filter((b) => b.type === type)
            .map((b) => ({ ...clone(b), props: { ...clone(b.props), id: `${slug}-${type.toLowerCase()}` } }) as typeof b);
        return { header: blocks('Header'), footer: blocks('Footer') };
      };
      if (home && !JSON.stringify(home.data).includes('"type":"ProductGrid"')) {
        const clean = isDeepStrictEqual(liveData(store.id, 'home', locale), home.data);
        const data = clone(home.data);
        const footerAt = data.content.findIndex((b) => b.type === 'Footer');
        data.content.splice(footerAt === -1 ? data.content.length : footerAt, 0, {
          type: 'ProductGrid',
          props: { id: 'home-shop-grid', collectionId: store.collectionId, limit: 4, columns: 4 },
        });
        newRevision(store.id, 'home', locale, data, 'editor', actor);
        added = true;
        if (clean) publishable.push({ slug: 'home', locale });
      }
      for (const [slug, build] of [['delivery', deliveryData], ['contact', contactData]] as const) {
        // A page the owner removed stays removed.
        if (state.pages[pageKey(store.id, slug, locale)]) continue;
        newRevision(store.id, slug, locale, build(store.name, frame(slug)), 'template', actor);
        added = true;
        publishable.push({ slug, locale });
      }
    }
    return { added, publishable };
  };

  const updateStore = (
    tenantId: string,
    storeId: string,
    patch: { name?: unknown; serveType?: unknown; catalogId?: unknown; extraCatalogIds?: unknown },
    actor: string,
  ) => {
    const store = assertOwner(tenantId, storeId);
    const { name, serveType, catalogId, extraCatalogIds } = patch;
    if ([name, serveType, catalogId, extraCatalogIds].every((v) => v === undefined)) throw new ValidationError('Nothing to change');
    if (catalogId !== undefined && !isCatalogOrNone(catalogId)) throw new ValidationError('Invalid catalogId');
    if (extraCatalogIds !== undefined) {
      if (!Array.isArray(extraCatalogIds) || !extraCatalogIds.every((id) => id !== '' && isCatalogOrNone(id))) {
        throw new ValidationError('Invalid extraCatalogIds');
      }
      if (store.collectionId === '') throw new ValidationError('The site has no shop');
    }
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (name !== undefined && (trimmed.length === 0 || trimmed.length > MAX_STORE_NAME)) {
      throw new ValidationError('Invalid name');
    }
    if (serveType !== undefined) {
      if (serveType !== 'dynamic') throw new ValidationError('Invalid serveType');
      if (store.isTemplate) throw new ValidationError('A template has no serve type to change');
      if (store.serveType === 'dynamic') throw new ConflictError(`Store ${storeId} is already dynamic`);
    }
    const enablesShop = catalogId !== undefined && catalogId !== '' && store.serveType === 'static';
    const turnsShopOn = Boolean(catalogId) && store.collectionId === '' && !store.isTemplate;
    const at = new Date().toISOString();
    if (name !== undefined) store.name = trimmed;
    if (catalogId !== undefined) {
      if (catalogId) delete store.shopDisabled;
      else if (store.collectionId !== '') store.shopDisabled = true;
      store.collectionId = catalogId as string;
    }
    if (catalogId !== undefined || extraCatalogIds !== undefined) {
      const wanted = (extraCatalogIds as string[] | undefined) ?? store.extraCollectionIds ?? [];
      const extra = [...new Set(wanted)].filter((id) => id !== store.collectionId);
      if (extra.length) store.extraCollectionIds = extra;
      else delete store.extraCollectionIds;
    }
    if (enablesShop) {
      store.serveType = 'dynamic';
      addRun(convertRun(tenantId, storeId, actor, at));
    }
    if (serveType !== undefined) {
      store.serveType = serveType;
      addRun(convertRun(tenantId, storeId, actor, at));
    }
    const pages = turnsShopOn ? ensureShopPages(store, actor) : undefined;
    touch(store, actor, pages?.added ?? false, at);
    if (pages?.publishable.length && liveVersion(storeId)) {
      publishVersion(tenantId, storeId, actor, { pages: pages.publishable, theme: false, settings: false });
    }
    return store;
  };

  const isCatalogOrNone = (id: unknown) => id === '' || (typeof id === 'string' && state.catalogs.some((c) => c.id === id));

  const catalogProducts = (collectionId: string) => state.products.filter((p) => p.collectionId === collectionId);

  const productRows = (storeId: string): StoreProduct[] => own(state.storeProducts, storeId) ?? [];
  const sold = (store: Store) => listProducts(store, productRows(store.id), state.products);
  const shown = (store: Store, row: StoreProduct) => adminProduct(store, productRows(store.id), state.products, row);

  const assertShop = (tenantId: string, storeId: string): Store => {
    const store = assertOwner(tenantId, storeId);
    if (store.collectionId === '') throw new ValidationError('The site has no shop');
    return store;
  };

  const soldRow = (store: Store, productId: string): StoreProduct => {
    const row = sold(store).some((p) => p.id === productId) && productRows(store.id).find((r) => r.id === productId);
    if (!row) throw new NotFoundError(`Product ${productId} not found`);
    return row;
  };

  const addRow = (store: Store, row: StoreProduct) => {
    (state.storeProducts[store.id] ??= []).push(row);
    return row;
  };

  const newLinkedRow = (store: Store, platformProductId: string, values: Partial<StoreProduct> = {}) =>
    addRow(store, {
      ...values,
      id: freeId(platformProductId, productRows(store.id), own(state.retiredProducts, store.id)),
      storeId: store.id,
      platformProductId,
      addedIndividually: true,
      hidden: false,
    });

  const newOwnRow = (store: Store, values: Pick<StoreProduct, 'sku' | 'title' | 'description' | 'imageUrl' | 'price'>) =>
    addRow(store, { ...values, id: `own-${crypto.randomUUID()}`, storeId: store.id, addedIndividually: true, hidden: false });

  const onSite = (here: AdminProduct[], rows: StoreProduct[], p: { sku: string; platformProductId?: string }) =>
    here.some((x) => x.sku.toLowerCase() === p.sku.toLowerCase()) ||
    (p.platformProductId !== undefined && rows.some((r) => r.platformProductId === p.platformProductId));

  const importSource = (tenantId: string, storeId: string, sourceStoreId: string) => {
    const store = assertShop(tenantId, storeId);
    const source = assertOwner(tenantId, sourceStoreId);
    if (source.id === store.id) throw new ValidationError('Choose another site');
    return { store, source };
  };

  const assertPlatform = (tenantId: string) => {
    if (tenantId !== PLATFORM_TENANT) throw new ForbiddenError('Only the platform tenant can manage templates');
  };

  // A soft-deleted page keeps its revisions under its key; every draft read goes through these two.
  const draftRevisions = (key: string): Revision[] | undefined =>
    Object.hasOwn(state.deletedPages, key) ? undefined : own(state.pages, key);

  const latest = (storeId: string, slug: string, locale: string): Revision => {
    const revs = draftRevisions(pageKey(storeId, slug, locale));
    const rev = revs?.[revs.length - 1];
    if (!rev) throw new NotFoundError(`Page ${slug}/${locale} not found`);
    return rev;
  };

  const storePages = (storeId: string): Revision[] =>
    Object.entries(state.pages)
      .filter(([key]) => draftRevisions(key))
      .map(([, revs]) => revs[revs.length - 1])
      .filter((r): r is Revision => !!r && r.storeId === storeId);

  const newRevision = (
    storeId: string,
    slug: string,
    locale: string,
    data: PageData,
    source: Revision['source'],
    actor: string,
    basedOnId?: string,
  ) => {
    const revs = (state.pages[pageKey(storeId, slug, locale)] ??= []);
    const rev: Revision = {
      id: crypto.randomUUID(),
      storeId,
      slug,
      locale,
      number: revs.reduce((m, r) => Math.max(m, r.number), 0) + 1,
      data,
      source,
      ...(basedOnId === undefined ? {} : { basedOnId }),
      status: 'draft',
      createdAt: new Date().toISOString(),
      createdBy: actor,
    };
    revs.push(rev);
    return rev;
  };

  // Only the store's own page keys are searched, so an id from another store or tenant is never found.
  const findRevision = (storeId: string, revisionId: string, page?: { slug: string; locale: string }): Revision => {
    for (const [key, revs] of Object.entries(state.pages)) {
      if (!draftRevisions(key)) continue;
      const rev = revs.find((r) => r.id === revisionId);
      if (rev && rev.storeId === storeId && (!page || (rev.slug === page.slug && rev.locale === page.locale))) return rev;
    }
    throw new NotFoundError(`Revision ${revisionId} not found`);
  };

  const liveVersion = (storeId: string): PublishVersion | undefined => {
    const v = own(state.versions, storeId);
    return v?.list.find((x) => x.id === v.currentId);
  };

  const newStoreRecord = (
    tenantId: string,
    name: string,
    isTemplate: boolean,
    subdomain: string,
    actor: string,
    from?: Store,
    tier: Tier = 'shared',
    catalogId?: string,
  ): Store => {
    const now = new Date().toISOString();
    const store: Store = {
      id: crypto.randomUUID(),
      tenantId,
      name,
      isTemplate,
      subdomain,
      theme: from ? { ...from.theme } : {},
      settings: from ? clone(from.settings) : settingsOrDefault(undefined),
      locales: from ? [...from.locales] : [DEFAULT_LOCALE],
      collectionId: catalogId ?? (from ? from.collectionId : 'col-merch'),
      supportsShop: from ? from.supportsShop || (isTemplate && from.collectionId !== '') : false,
      serveType: from?.serveType ?? 'dynamic',
      tier,
      updatedAt: now,
      updatedBy: actor,
      draftChangedAt: now,
    };
    state.stores[store.id] = store;
    state.versions[store.id] = { list: [], currentId: null };
    return store;
  };

  const copyTemplatePages = (storeId: string, templateId: string, actor: string) => {
    for (const rev of storePages(templateId)) {
      if (state.pages[pageKey(storeId, rev.slug, rev.locale)]) continue;
      newRevision(storeId, rev.slug, rev.locale, clone(rev.data), 'template', actor);
    }
  };

  const pageIn = (version: PublishVersion, slug: string, locale: string) =>
    version.pages.find((p) => p.slug === slug && p.locale === locale);

  const summarizePages = (storeId: string): PageSummary[] => {
    const v = own(state.versions, storeId);
    const live = v?.list.find((x) => x.id === v.currentId);
    const chain = live ? v!.list.filter((x) => x.number <= live.number).sort((a, b) => b.number - a.number) : [];
    const since = (slug: string, locale: string, data: PageData) => {
      let number = live!.number;
      for (const x of chain) {
        const page = pageIn(x, slug, locale);
        if (!page || !isDeepStrictEqual(page.data, data)) break;
        number = x.number;
      }
      return number;
    };
    const drafts = storePages(storeId).map((r): PageSummary => {
      const published = live && pageIn(live, r.slug, r.locale);
      return {
        slug: r.slug,
        locale: r.locale,
        title: r.data.root.props.title ?? r.slug,
        status: !published ? 'new' : isDeepStrictEqual(published.data, r.data) ? 'published' : 'changed',
        version: published ? since(r.slug, r.locale, published.data) : null,
        updatedAt: r.createdAt,
        ...(r.createdBy ? { updatedBy: r.createdBy } : {}),
      };
    });
    const removed = (live?.pages ?? [])
      .filter((p) => !draftRevisions(pageKey(storeId, p.slug, p.locale)))
      .map(
        (p): PageSummary => ({
          slug: p.slug,
          locale: p.locale,
          title: p.data.root.props.title ?? p.slug,
          status: 'removed',
          version: since(p.slug, p.locale, p.data),
          updatedAt: live!.createdAt,
          updatedBy: live!.createdBy,
        }),
      );
    return [...drafts, ...removed];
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

      create: (tenantId, i, actor = SYSTEM_ACTOR) =>
        write(() => {
          if (!SUBDOMAIN_RE.test(i.subdomain)) throw new ValidationError('Invalid subdomain');
          const template = own(state.stores, i.templateId);
          if (!template?.isTemplate) throw new NotFoundError(`Template ${i.templateId} not found`);
          const serveType = i.serveType ?? template.serveType;
          assertTierFits(serveType, i.tier ?? 'shared');
          if (i.catalogId !== undefined && !isCatalogOrNone(i.catalogId)) throw new ValidationError('Unknown catalog');
          if (i.catalogId && serveType !== 'dynamic') throw new ValidationError('A static site has no shop');
          if (Object.values(state.stores).some((s) => s.subdomain === i.subdomain)) {
            throw new ConflictError(`Subdomain ${i.subdomain} is taken`);
          }
          const catalogId = serveType === 'dynamic' ? i.catalogId : '';
          const store = newStoreRecord(tenantId, i.name, false, i.skipClone ? '' : i.subdomain, actor, template, i.tier, catalogId);
          store.serveType = serveType;
          if (!i.skipClone) {
            copyTemplatePages(store.id, template.id, actor);
            if (store.collectionId !== '') ensureShopPages(store, actor);
          }
          return store;
        }),

      cloneTemplate: (tenantId, storeId, templateId, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const template = own(state.stores, templateId);
          if (!template?.isTemplate) throw new NotFoundError(`Template ${templateId} not found`);
          copyTemplatePages(storeId, template.id, actor);
          if (store.collectionId !== '' && !store.isTemplate) ensureShopPages(store, actor);
          touch(store, actor, true);
        }),

      assignSubdomain: (tenantId, storeId, subdomain, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (!SUBDOMAIN_RE.test(subdomain)) throw new ValidationError('Invalid subdomain');
          if (Object.values(state.stores).some((s) => s.id !== storeId && s.subdomain === subdomain)) {
            throw new ConflictError(`Subdomain ${subdomain} is taken`);
          }
          store.subdomain = subdomain;
          touch(store, actor, false);
        }),

      setTier: (tenantId, storeId, tier, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (!TIERS.includes(tier)) throw new ValidationError('Invalid tier');
          if (store.serveType === 'static' && tier !== 'shared') throw new ConflictError(STATIC_ON_EDGE);
          store.tier = tier;
          touch(store, actor, false);
        }),

      rename: (tenantId, storeId, name, actor = SYSTEM_ACTOR) => write(() => updateStore(tenantId, storeId, { name }, actor)),

      update: (tenantId, storeId, patch, actor = SYSTEM_ACTOR) => write(() => updateStore(tenantId, storeId, patch, actor)),

      updateTheme: (tenantId, storeId, theme, actor = SYSTEM_ACTOR, opts = {}) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const entries = typeof theme === 'object' && theme !== null && !Array.isArray(theme) ? Object.entries(theme) : undefined;
          if (!entries) throw new ValidationError('Invalid theme');
          if (entries.length > MAX_THEME_KEYS) throw new ValidationError(`Too many theme keys (at most ${MAX_THEME_KEYS})`);
          for (const [key, value] of entries) {
            const reason = themeEntryError(key, value);
            if (reason) throw new ValidationError(`Invalid theme key "${key}": ${reason}`);
          }
          const next = Object.fromEntries(entries.map(([k, v]) => [k, v.trim()]));
          if (opts.merge && Object.keys({ ...store.theme, ...next }).length > MAX_THEME_KEYS) {
            throw new ValidationError(`Too many theme keys (at most ${MAX_THEME_KEYS})`);
          }
          const at = new Date().toISOString();
          store.theme = opts.merge ? { ...store.theme, ...next } : next;
          addRun(themeRun(tenantId, storeId, actor, at));
          touch(store, actor, false, at);
          return store;
        }),

      updateSettings: (tenantId, storeId, patch, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const parsed = parseSettingsPatch(patch);
          if (!parsed.ok) throw new ValidationError(parsed.error);
          if (Object.keys(parsed.value.seo).length === 0) throw new ValidationError('Nothing to change');
          const at = new Date().toISOString();
          store.settings = { seo: { ...store.settings.seo, ...parsed.value.seo } };
          addRun(settingsRun(tenantId, storeId, actor, at));
          touch(store, actor, false, at);
          return store;
        }),

      remove: (tenantId, storeId) =>
        write(() => {
          assertOwner(tenantId, storeId);
          delete state.stores[storeId];
          delete state.versions[storeId];
          delete state.storeProducts[storeId];
          delete state.retiredProducts[storeId];
          for (const run of runsOf(state, storeId)) delete state.runs[run.id];
          for (const key of Object.keys(state.pages)) {
            if (state.pages[key]?.[0]?.storeId === storeId) {
              delete state.pages[key];
              delete state.deletedPages[key];
            }
          }
        }),

      summaries: (tenantId) =>
        read(() =>
          Object.fromEntries(
            Object.values(state.stores)
              .filter((s) => s.tenantId === tenantId)
              .map((s) => [
                s.id,
                summarizeStore(
                  s,
                  own(state.versions, s.id) ?? { list: [], currentId: null },
                  runsOf(state, s.id),
                  summarizePages(s.id).some((p) => p.status !== 'published'),
                ),
              ]),
          ),
        ),

      createTemplate: (tenantId, i, actor = SYSTEM_ACTOR) =>
        write(() => {
          assertPlatform(tenantId);
          const tpl = newStoreRecord(PLATFORM_TENANT, i.name, true, '', actor);
          const data = { content: [], root: { props: { title: i.name } } };
          newRevision(tpl.id, 'home', DEFAULT_LOCALE, data, 'template', actor);
          return tpl;
        }),

      saveAsTemplate: (tenantId, storeId, i, actor = SYSTEM_ACTOR) =>
        write(() => {
          assertPlatform(tenantId);
          const source = getStore(storeId);
          const tpl = newStoreRecord(PLATFORM_TENANT, i.name, true, '', actor, source);
          for (const rev of storePages(storeId)) {
            newRevision(tpl.id, rev.slug, rev.locale, clone(rev.data), 'template', actor);
          }
          return tpl;
        }),
    },

    pages: {
      create: (tenantId, storeId, i, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (!SLUG_RE.test(i.slug) || i.slug.length > 60 || RESERVED_SLUGS.has(i.slug)) {
            throw new ValidationError(`Invalid slug "${i.slug}"`);
          }
          const key = pageKey(storeId, i.slug, i.locale);
          if (draftRevisions(key)) throw new ConflictError(`Page ${i.slug}/${i.locale} already exists`);
          delete state.deletedPages[key];
          touch(store, actor, true);
          const data = { content: [], root: { props: { title: i.title } } };
          return newRevision(storeId, i.slug, i.locale, data, 'editor', actor);
        }),

      remove: (tenantId, storeId, slug, locale, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (slug === 'home') throw new ValidationError('The home page cannot be removed');
          latest(storeId, slug, locale);
          state.deletedPages[pageKey(storeId, slug, locale)] = true;
          touch(store, actor, true);
        }),

      restorePage: (tenantId, storeId, slug, locale, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const key = pageKey(storeId, slug, locale);
          const live = liveVersion(storeId);
          const livePage = live && pageIn(live, slug, locale);
          const revs = own(state.pages, key);
          const deleted = Object.hasOwn(state.deletedPages, key) || !revs;
          if (!livePage || !deleted) throw new NotFoundError(`No deleted live page ${slug}/${locale}`);
          const from = revs?.find((r) => r.id === livePage.revisionId);
          delete state.deletedPages[key];
          const rev = newRevision(storeId, slug, locale, clone(livePage.data), 'restore', actor, from?.id);
          touch(store, actor, true, rev.createdAt);
          const revisionNumber = from ? { from: from.number, to: rev.number } : undefined;
          addRun(restoreRun(tenantId, storeId, actor, rev.createdAt, { revisionId: rev.id, revisionNumber }));
          return rev;
        }),

      list: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return summarizePages(storeId);
        }),

      getDraft: (tenantId, storeId, slug, locale) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return latest(storeId, slug, locale);
        }),

      saveDraft: (tenantId, storeId, slug, locale, data, source, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          latest(storeId, slug, locale);
          const result = validatePage(data);
          if (!result.ok) throw new ValidationError('Invalid page data', result.issues);
          touch(store, actor, true);
          return newRevision(storeId, slug, locale, result.data, source, actor);
        }),

      listRevisions: (tenantId, storeId, slug, locale) =>
        read(() => {
          assertOwner(tenantId, storeId);
          const head = latest(storeId, slug, locale);
          const revs = state.pages[pageKey(storeId, slug, locale)]!;
          const live = liveVersion(storeId);
          const liveId = live && pageIn(live, slug, locale)?.revisionId;
          const list = [...(own(state.versions, storeId)?.list ?? [])].sort((a, b) => a.number - b.number);
          const numberOf = new Map(revs.map((r) => [r.id, r.number]));
          return [...revs]
            .sort((a, b) => b.number - a.number)
            .map((r): RevisionSummary => {
              const basedOnNumber = r.basedOnId === undefined ? undefined : numberOf.get(r.basedOnId);
              return {
                id: r.id,
                number: r.number,
                source: r.source,
                status: r.status,
                ...(r.basedOnId === undefined ? {} : { basedOnId: r.basedOnId }),
                ...(basedOnNumber === undefined ? {} : { basedOnNumber }),
                createdAt: r.createdAt,
                ...(r.createdBy ? { createdBy: r.createdBy } : {}),
                isDraft: r === head,
                isLive: r.id === liveId,
                versions: list
                  .filter((x) => x.pages.some((p) => p.revisionId === r.id))
                  .map((x) => formatVersion(x.number)),
              };
            });
        }),

      getRevision: (tenantId, storeId, revisionId, page) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return findRevision(storeId, revisionId, page);
        }),

      restoreRevision: (tenantId, storeId, revisionId, actor = SYSTEM_ACTOR, opts = {}) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const from = findRevision(storeId, revisionId, opts.page);
          const head = latest(storeId, from.slug, from.locale);
          if (opts.basedOnId !== undefined && opts.basedOnId !== head.id) {
            throw new ConflictError(`Page ${from.slug}/${from.locale} changed since revision ${opts.basedOnId}`);
          }
          const rev = newRevision(storeId, from.slug, from.locale, clone(from.data), 'restore', actor, from.id);
          touch(store, actor, true, rev.createdAt);
          const revisionNumber = { from: from.number, to: rev.number };
          addRun(restoreRun(tenantId, storeId, actor, rev.createdAt, { revisionId: rev.id, revisionNumber }));
          return rev;
        }),

      getPublished: (storeId, slug, locale) =>
        read(() => {
          const v = own(state.versions, storeId);
          const version = v?.list.find((x) => x.id === v.currentId);
          const page = version?.pages.find((p) => p.slug === slug && p.locale === locale);
          return version && page ? { data: page.data, theme: version.theme, settings: version.settings, versionId: version.id } : null;
        }),
    },

    publish: {
      create: (tenantId, storeId, actor = SYSTEM_ACTOR, opts = {}) => write(() => publishVersion(tenantId, storeId, actor, opts)),

      rollback: (tenantId, storeId, versionId, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const v = own(state.versions, storeId);
          if (!v?.list.some((x) => x.id === versionId)) throw new NotFoundError(`Version ${versionId} not found`);
          if (v.currentId === versionId) throw new ConflictError('Version is already live');
          const from = v.currentId;
          v.currentId = versionId;
          const at = new Date().toISOString();
          touch(store, actor, false, at);
          const ids = { versionId, ...(from ? { fromVersionId: from } : {}) };
          addRun(publishRun(tenantId, storeId, 'rollback', actor, at, ids));
        }),

      diff: (tenantId, storeId, versionId) =>
        read((): VersionDiff => {
          assertOwner(tenantId, storeId);
          const v = own(state.versions, storeId);
          const to = v?.list.find((x) => x.id === versionId);
          if (!to) throw new NotFoundError(`Version ${versionId} not found`);
          const from = liveVersion(storeId);
          const before = from?.pages ?? [];
          const pages: VersionDiff['pages'] = [];
          for (const p of to.pages) {
            const was = from && pageIn(from, p.slug, p.locale);
            if (!was) pages.push({ slug: p.slug, locale: p.locale, change: 'added' });
            else if (!isDeepStrictEqual(was.data, p.data)) pages.push({ slug: p.slug, locale: p.locale, change: 'changed' });
          }
          for (const p of before) {
            if (!pageIn(to, p.slug, p.locale)) pages.push({ slug: p.slug, locale: p.locale, change: 'removed' });
          }
          pages.sort((a, b) => a.slug.localeCompare(b.slug) || a.locale.localeCompare(b.locale));
          return {
            from: from?.number ?? 0,
            to: to.number,
            pages,
            theme: from && !isDeepStrictEqual(from.theme, to.theme) ? 'changed' : 'same',
            settings: from && !isDeepStrictEqual(from.settings, to.settings) ? 'changed' : 'same',
          };
        }),

      list: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return [...(own(state.versions, storeId)?.list ?? [])].reverse();
        }),

      current: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return own(state.versions, storeId)?.currentId ?? null;
        }),
    },

    runs: {
      start: (tenantId, run) =>
        write(() => {
          if (run.storeId !== undefined) assertOwner(tenantId, run.storeId);
          return addRun(newRun(tenantId, run));
        }),

      update: (tenantId, runId, patch) =>
        write(() => {
          const run = getRun(tenantId, runId);
          if (patch.storeId !== undefined) assertOwner(tenantId, patch.storeId);
          Object.assign(run, patch);
          return run;
        }),

      list: (tenantId, storeId) =>
        read(() => {
          if (storeId === undefined) return runsWhere(state, (r) => r.tenantId === tenantId);
          assertOwner(tenantId, storeId);
          return runsOf(state, storeId);
        }),
    },

    catalog: {
      list: () => read(() => state.catalogs),
      products: (collectionId) => read(() => catalogProducts(collectionId)),
    },

    shop: {
      products: (tenantId, storeId) => read(() => sold(assertOwner(tenantId, storeId))),

      nextSku: (tenantId, storeId) =>
        read(() => nextOwnSku(takenSkus(productRows(assertOwner(tenantId, storeId).id), state.products))),

      createProduct: (tenantId, storeId, input) =>
        write(() => {
          const store = assertShop(tenantId, storeId);
          const { sku: wanted, description = '', imageUrl = '', ...fields } = parseNewProduct(input);
          const taken = takenSkus(productRows(store.id), state.products);
          const sku = wanted || nextOwnSku(taken);
          if (taken.has(sku.toLowerCase())) throw new ConflictError(`SKU ${sku} is taken`);
          return shown(store, newOwnRow(store, { sku, description, imageUrl, ...fields }));
        }),

      updateProduct: (tenantId, storeId, productId, patch) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const row = soldRow(store, productId);
          applyPatch(row, state.products.find((p) => p.id === row.platformProductId), patch);
          return shown(store, row);
        }),

      unlinkProduct: (tenantId, storeId, productId) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const row = soldRow(store, productId);
          const platformProductId = row.platformProductId;
          if (!platformProductId) throw new ConflictError(`Product ${productId} is not linked to the platform`);
          const current = shown(store, row);
          Object.assign(row, {
            title: current.name,
            description: current.description,
            imageUrl: current.imageUrl,
            price: current.price,
            sku: nextOwnSku(takenSkus(productRows(store.id), state.products)),
            originPlatformProductId: platformProductId,
            addedIndividually: true,
          });
          delete row.platformProductId;
          return shown(store, row);
        }),

      removeProduct: (tenantId, storeId, productId) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const row = soldRow(store, productId);
          const current = shown(store, row);
          if (current.source !== 'own' && !current.removable) {
            throw new ConflictError(`${current.name} is included via a category; hide it instead`);
          }
          if (current.source === 'own') (state.retiredProducts[store.id] ??= {})[row.id] = current.name;
          state.storeProducts[store.id] = productRows(store.id).filter((r) => r !== row);
        }),

      platformProducts: (tenantId, storeId) =>
        read(() => {
          const store = assertOwner(tenantId, storeId);
          const rows = productRows(store.id);
          const here = sold(store);
          return state.products.map((p) => ({
            ...p,
            included: here.some((x) => x.source === 'catalog' && x.sku === p.sku),
            onSite: onSite(here, rows, { sku: p.sku, platformProductId: p.id }),
            unlinkedCopy: rows.some((r) => r.originPlatformProductId === p.id),
          }));
        }),

      addPlatformProducts: (tenantId, storeId, productIds) =>
        write(() => {
          const store = assertShop(tenantId, storeId);
          const wanted = parseIds(productIds).map((id) => {
            const product = state.products.find((p) => p.id === id);
            if (!product) throw new NotFoundError(`Product ${id} not found`);
            return product;
          });
          const added: StoreProduct[] = [];
          for (const p of wanted) {
            if (!onSite(sold(store), productRows(store.id), { sku: p.sku, platformProductId: p.id })) {
              added.push(newLinkedRow(store, p.id));
            }
          }
          return added.map((row) => shown(store, row));
        }),

      importable: (tenantId, storeId, sourceStoreId) =>
        read(() => {
          const { store, source } = importSource(tenantId, storeId, sourceStoreId);
          const rows = productRows(store.id);
          const here = sold(store);
          return sold(source).map(({ id, sku, name, description, imageUrl, price, visible, source: from, platformProductId }) => ({
            id,
            sku,
            name,
            description,
            imageUrl,
            price,
            visible,
            source: from,
            // Own SKUs are numbered per site, so equal ones alone do not mean the same product.
            onSite:
              from === 'own'
                ? here.some((x) => x.source === 'own' && x.sku.toLowerCase() === sku.toLowerCase() && x.name === name)
                : onSite(here, rows, { sku, platformProductId }),
          }));
        }),

      importProducts: (tenantId, storeId, sourceStoreId, productIds) =>
        write(() => {
          const { store, source } = importSource(tenantId, storeId, sourceStoreId);
          const donors = parseIds(productIds).map((id) => {
            const donor = sold(source).find((p) => p.id === id);
            if (!donor) throw new NotFoundError(`Product ${id} not found`);
            return donor;
          });
          const here = sold(store);
          for (const donor of donors) {
            if (donor.platformProductId && onSite(here, productRows(store.id), donor)) {
              throw new ConflictError(`${donor.name} is already on this site`);
            }
          }
          const added = donors.map((donor) => {
            if (donor.platformProductId) return newLinkedRow(store, donor.platformProductId, donor.custom);
            const taken = takenSkus(productRows(store.id), state.products);
            const { name: title, description, imageUrl, price } = donor;
            const sku = taken.has(donor.sku.toLowerCase()) ? nextOwnSku(taken) : donor.sku;
            return newOwnRow(store, { sku, title, description, imageUrl, price });
          });
          return added.map((row) => shown(store, row));
        }),

      placeOrder: (tenantId, storeId, input) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const { customer, lines } = parseOrderInput(input);
          const products = sold(store);
          const retired = own(state.retiredProducts, storeId) ?? {};
          const priced = lines.map((line) => {
            const p = products.find((x) => x.id === line.productId);
            if (!p) throw new ValidationError(`${own(retired, line.productId) ?? `Product ${line.productId}`} is no longer available`);
            if (!p.visible) throw new ValidationError(`${p.name} is not available`);
            return { productId: p.id, name: p.name, price: p.price, quantity: line.quantity };
          });
          const sum = priced.reduce((acc, l) => acc + l.price * l.quantity, 0);
          const number = 1 + Math.max(0, ...state.orders.filter((o) => o.storeId === storeId).map((o) => o.number));
          const order: Order = {
            id: crypto.randomUUID(),
            number,
            tenantId,
            storeId,
            createdAt: new Date().toISOString(),
            customer,
            lines: priced,
            total: Math.round(sum * 100) / 100,
          };
          state.orders.push(order);
          return order;
        }),

      orders: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return state.orders.filter((o) => o.storeId === storeId).reverse();
        }),
    },
  };
}
