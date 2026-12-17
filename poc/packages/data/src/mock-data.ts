import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { LOCALE_NAMES, MAX_SITE_LOCALES, blockDefinitions, foreignMediaIssues, isLocaleLikeSlug, isSiteLocale, layoutPartOf, validatePage, walkNodes, type BlockType, type PageData, type PageNode, type ValidationIssue } from '@msf/block-schema';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import { checkValues, cleanMetadata, formSpecsOf, retentionCutoff } from './forms';
import { formNameIssues, formsOf, freeFormName, nameBlankForms, type SiteForm } from './form-names';
import { formatVersion, summarizeStore } from './history';
import { canBeHome, draftHome, homeCandidates, homeIn, settleHome } from './home';
import { MOCK_CATALOGS, mockProducts } from './mock-catalogs';
import { productPictureFor } from './product-pictures';
import { convertRun, newRun, publishRun, restoreRun, runsOf, runsWhere, settingsRun, themeRun } from './runs';
import { applySettingsPatch, isEmptyPatch, parseSettingsPatch, settingsOrDefault } from './settings-rules';
import { DEFAULT_THEME, parseTheme, themeOrDefault } from '@msf/block-schema';
import {
  pageKey,
  SEED_ACTOR,
  SEED_CATALOGS,
  seedCatalogOf,
  seedState,
  templateSlugs,
  type PageFrame,
  type State,
  productList,
  shopProductList,
} from './seed';
import {
  adminProduct,
  applyPatch,
  freeId,
  hasProduct,
  listProducts,
  nextOwnSku,
  parseIds,
  parseNewProduct,
  parseOrderInput,
  splitPricePatch,
  takenSkus,
} from './shop';
import { defaultLocaleOf } from './locale';
import { DEFAULT_CURRENCY, setPrices, siteCurrency, startingPrices } from './prices';
import { cleanShopTitle, isSystemSlug, notFoundPageData, SHOP_INFO_PAGES, SHOP_VIEWS, SYSTEM_PAGE_PATHS, systemPageData, type SystemPageSlug } from './shop-pages';
import { bodyOf, composePage, defaultLayout, layoutOf, type SiteLayout } from './layout';
import { upgradeTemplateLayout } from './template-layout';
import {
  PLATFORM_TENANT,
  SYSTEM_ACTOR,
  SUBMISSION_STATUSES,
  TIERS,
  type DataStore,
  type FormSpec,
  type LocaleSummary,
  type FormSubmission,
  type Money,
  type Order,
  type Product,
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

import { NOT_FOUND_SLUG, PAGE_TEMPLATES, templateBlocks } from './page-templates';
import { freeSlug, MAX_SLUG, slugify } from './slug';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUBDOMAIN_RE = SLUG_RE;
// Routes of the storefront that a page slug must not shadow.
const RESERVED_SLUGS: ReadonlySet<string> = new Set(['api', 'cart', 'checkout', 'order', 'p', 'product', 'products']);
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

const assertSlug = (slug: string) => {
  if (!SLUG_RE.test(slug) || slug.length > MAX_SLUG || RESERVED_SLUGS.has(slug)) throw new ValidationError(`Invalid slug "${slug}"`);
  if (isLocaleLikeSlug(slug)) throw new ValidationError('This address is reserved for a language');
};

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

/** Fields of state files written before `shopEnabled` and `storeProducts`. */
type LegacyStore = Store & { collectionId?: string; extraCollectionIds?: string[] };
type LegacyState = State & {
  /** Shared content by `tenant\0product`. */
  content?: Record<string, Pick<StoreProduct, 'title' | 'description' | 'imageUrl'>>;
  /** Site overrides by `store\0product`. */
  overrides?: Record<string, Pick<StoreProduct, 'title' | 'description' | 'hidden'>>;
};
type LegacyRow = StoreProduct & { originPlatformProductId?: string; addedIndividually?: boolean; price?: number };

/** An own product used to carry its price on the row, and a linked one followed the platform's: both become the site's records. */
function migratePrices(state: State): void {
  for (const [storeId, rows] of Object.entries(state.storeProducts)) {
    const currency = siteCurrency(own(state.stores, storeId)?.settings);
    for (const row of rows as LegacyRow[]) {
      const { price } = row;
      delete row.price;
      const platform = row.platformProductId ? state.products.find((x) => x.id === row.platformProductId) : undefined;
      if (state.productPrices.some((x) => x.storeId === storeId && x.productId === row.id && x.type === 'SALE')) continue;
      if (platform && typeof price !== 'number') {
        setPrices(state.productPrices, row, startingPrices(platform, currency));
        continue;
      }
      if (typeof price !== 'number' || row.platformProductId) continue;
      if (state.productPrices.some((p) => p.storeId === storeId && p.productId === row.id && p.type === 'SALE')) continue;
      state.productPrices.push({ id: crypto.randomUUID(), storeId, productId: row.id, type: 'SALE', money: { amount: price, currency } });
    }
  }
}

const DEMO_CATALOGS: Record<string, string> = { 'col-demo': 'col-merch', 'col-coffee': 'col-drinks' };

// The numbered demo products are gone; whatever sold them moves to a catalog that exists.
function dropDemoCatalogs(state: State): void {
  const demo = (id: string) => Object.hasOwn(DEMO_CATALOGS, id);
  if (!state.catalogs.some((c) => demo(c.id)) && !state.products.some((p) => demo(p.collectionId))) return;
  for (const store of Object.values(state.stores) as LegacyStore[]) {
    const next = DEMO_CATALOGS[store.collectionId ?? ''];
    if (next) store.collectionId = seedCatalogOf(store.id) ?? next;
  }
  state.catalogs = state.catalogs.filter((c) => !demo(c.id));
  state.products = state.products.filter((p) => !demo(p.collectionId));
}

/**
 * A shop used to sell its catalogs live. Their products become the site's own rows, with the shared content and the
 * site's overrides merged in. The ids come out the same on every load, because reads do not save.
 */
function migrateShops(state: LegacyState): void {
  const { content = {}, overrides = {} } = state;
  for (const store of Object.values(state.stores) as LegacyStore[]) {
    if (store.shopEnabled !== undefined) continue;
    store.shopEnabled = Boolean(store.collectionId);
    const rows: LegacyRow[] = [...(own(state.storeProducts, store.id) ?? [])];
    const catalogs = store.collectionId ? [store.collectionId, ...(store.extraCollectionIds ?? [])] : [];
    const wanted = catalogs.flatMap((c) => state.products.filter((p) => p.collectionId === c));
    // A site whose shop is off has no catalog, yet keeps what it changed.
    for (const key of Object.keys(overrides)) {
      const [storeId, productId] = key.split('\u0000');
      const product = storeId === store.id && state.products.find((p) => p.id === productId);
      if (product && !wanted.includes(product)) wanted.push(product);
    }
    for (const p of wanted) {
      const unlinked = rows.some((r) => r.originPlatformProductId === p.id);
      if (unlinked || hasProduct(rows, state.products, { sku: p.sku, platformProductId: p.id })) continue;
      const shared = own(content, `${store.tenantId}\u0000${p.id}`);
      const site = own(overrides, `${store.id}\u0000${p.id}`);
      const id = freeId(p.id, rows);
      rows.push({ id, storeId: store.id, platformProductId: p.id, ...shared, ...site, hidden: site?.hidden === true });
    }
    if (rows.length) state.storeProducts[store.id] = rows.map(({ originPlatformProductId: _, addedIndividually: __, ...row }) => row);
    delete store.collectionId;
    delete store.extraCollectionIds;
  }
  delete state.content;
  delete state.overrides;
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
    delete state.stores[id]!.layouts;
    for (const [key, revisions] of Object.entries(seed.pages)) {
      // Reads reload without saving, so these ids must come out the same on every load.
      if (key.startsWith(`${id}\u0000`)) state.pages[key] = revisions.map((r) => ({ ...r, id: `seed-${id}-${r.slug}-${r.number}` }));
    }
  }
}

const ADD_TO_CART = 'addToCart';

// What a system page cannot be saved without, as messages for the owner.
function missingBlocks(slug: SystemPageSlug, data: PageData): string[] {
  const found = new Set<string>();
  walkNodes(data.content, (node) => {
    if (node.type === 'Cart') found.add(`Cart:${String(node.props.view)}`);
    else if ((node.type === 'Button' || node.type === 'Image') && node.props.action === 'addToCart') found.add(ADD_TO_CART);
    found.add(node.type);
  });
  if (slug === 'product') return found.has(ADD_TO_CART) ? [] : ['Add to cart button'];
  const needed = slug === 'products' ? 'ProductList' : `Cart:${SHOP_VIEWS[slug]}`;
  return found.has(needed) ? [] : [blockDefinitions[needed.split(':')[0] as BlockType].label];
}

// Drafts and published snapshots alike, so renaming does not turn a published page into a changed one.
function cleanShopTitles(state: State) {
  const clean = (storeId: string, slug: string, data: PageData) => {
    const store = own(state.stores, storeId);
    if (!store?.shopEnabled && !store?.shopDisabled) return;
    const title = cleanShopTitle(slug, data.root.props.title);
    if (title !== data.root.props.title) data.root.props.title = title;
  };
  for (const revisions of Object.values(state.pages)) for (const r of revisions) clean(r.storeId, r.slug, r.data);
  for (const [storeId, v] of Object.entries(state.versions)) {
    for (const version of v.list) for (const p of version.pages) clean(storeId, p.slug, p.data);
  }
}

// Adds the shop pages a site never had. One the owner removed keeps its history, so it stays removed.
function addShopPages(
  state: State,
  store: Store,
  locale: string,
  rev: (slug: string) => Pick<Revision, 'id' | 'createdAt' | 'createdBy'>,
): string[] {
  const homeKey = pageKey(store.id, 'home', locale);
  const home = Object.hasOwn(state.deletedPages, homeKey) ? undefined : own(state.pages, homeKey)?.at(-1);
  const frame = (): PageFrame => {
    const blocks = (part: 'header' | 'footer') => clone(layoutOf(home?.data.content ?? [])[part]);
    return { header: blocks('header'), footer: blocks('footer') };
  };
  const pages: [string, (name: string, frame: PageFrame) => PageData][] = [
    ...(Object.keys(SYSTEM_PAGE_PATHS) as SystemPageSlug[]).map(
      (slug): [string, (name: string, frame: PageFrame) => PageData] => [slug, (_name, f) => systemPageData(slug, f)],
    ),
    ...SHOP_INFO_PAGES,
  ];
  const added: string[] = [];
  for (const [slug, build] of pages) {
    const key = pageKey(store.id, slug, locale);
    if (state.pages[key]) continue;
    const data = build(store.name, frame());
    state.pages[key] = [{ ...rev(slug), storeId: store.id, slug, locale, number: 1, data, source: 'template', status: 'draft' }];
    added.push(slug);
  }
  return added;
}

// The demo shops start with their shop pages already live.
function seededShops(): State {
  const state = seedState();
  state.deletedPages ??= {};
  for (const store of Object.values(state.stores)) {
    if (!store.shopEnabled || store.isTemplate) continue;
    for (const locale of store.locales) {
      const home = state.pages[pageKey(store.id, 'home', locale)]?.[0];
      if (!home) continue;
      const slugs = addShopPages(state, store, locale, (slug) => ({
        id: `seed-${store.id}-${slug}-${locale}`,
        createdAt: home.createdAt,
        createdBy: home.createdBy,
      }));
      const versions = state.versions[store.id]?.list ?? [];
      if (versions.length === 0) continue;
      for (const slug of slugs) {
        const rev = state.pages[pageKey(store.id, slug, locale)]![0]!;
        rev.status = 'provision';
        for (const version of versions) version.pages.push({ slug, locale, data: rev.data, revisionId: rev.id });
      }
    }
  }
  return state;
}

// A site from before the shared layout takes it from its home page, or from the first page that has one.
function layoutFrom(pages: { slug: string; data: PageData }[]): SiteLayout {
  const ordered = [...pages].sort((a, b) => Number(b.slug === 'home') - Number(a.slug === 'home'));
  const first = (part: keyof SiteLayout) => ordered.map((p) => layoutOf(p.data.content)[part]).find((blocks) => blocks.length) ?? [];
  return clone({ header: first('header'), footer: first('footer') });
}

const draftHeads = (state: State, storeId: string, locale?: string): Revision[] =>
  Object.entries(state.pages)
    .filter(([key]) => key.startsWith(`${storeId}\u0000`) && !Object.hasOwn(state.deletedPages, key))
    .map(([, revisions]) => revisions.at(-1)!)
    .filter((r) => locale === undefined || r.locale === locale);

const siteDefaults = (store: Store) => defaultLayout(store.name, new Date(store.updatedAt).getFullYear());

// A site has both parts; a template may lack one, so that a site made from it gets one under its own name.
function fillLayout(store: Store, layout: SiteLayout): SiteLayout {
  if (store.isTemplate) return layout;
  const fallback = siteDefaults(store);
  return { header: layout.header.length ? layout.header : fallback.header, footer: layout.footer.length ? layout.footer : fallback.footer };
}

// Moves the header and footer off the pages: drafts take the site's layout, each published version its own.
function shareLayouts(state: State) {
  const strip = (data: PageData) => {
    data.content = bodyOf(data).content;
  };
  for (const [id, store] of Object.entries(state.stores)) {
    const main = store.locales[0] ?? DEFAULT_LOCALE;
    // A site from before the languages had one header and footer, which is its default language's.
    const legacy = store as { layout?: SiteLayout };
    store.layouts ??= legacy.layout ? { [main]: legacy.layout } : {};
    delete legacy.layout;
    for (const locale of store.locales) store.layouts[locale] ??= fillLayout(store, layoutFrom(draftHeads(state, id, locale)));
    for (const version of own(state.versions, id)?.list ?? []) {
      const old = version as { layout?: SiteLayout };
      version.layouts ??= old.layout ? { [main]: old.layout } : {};
      delete old.layout;
      for (const locale of store.locales) version.layouts[locale] ??= fillLayout(store, layoutFrom(version.pages.filter((p) => p.locale === locale)));
      for (const page of version.pages) strip(page.data);
    }
  }
  for (const revisions of Object.values(state.pages)) for (const r of revisions) strip(r.data);
  for (const store of Object.values(state.stores)) {
    if (!store.isTemplate) continue;
    for (const layout of Object.values(store.layouts ?? {})) upgradeTemplateLayout(layout, store.shopEnabled || store.supportsShop);
  }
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
    s.supportsShop ??= s.serveType === 'dynamic' && Boolean((s as LegacyStore).collectionId);
    s.settings = settingsOrDefault(s.settings);
    s.theme = themeOrDefault(s.theme);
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
      x.theme = themeOrDefault(x.theme);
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
  state.productPrices ??= [];
  state.retiredProducts ??= {};
  state.orders ??= [];
  state.formSubmissions ??= [];
  dropDemoCatalogs(state);
  refreshSeedTemplates(state);
  for (const p of state.products) {
    p.sku ??= p.id;
    p.description ??= '';
  }
  for (const c of MOCK_CATALOGS) {
    if (!state.catalogs.some((x) => x.id === c.id)) state.catalogs.push({ ...c });
    if (!state.products.some((p) => p.collectionId === c.id)) state.products.push(...mockProducts(c.id));
    for (const mock of mockProducts(c.id)) {
      const known = state.products.find((p) => p.id === mock.id && p.collectionId === c.id);
      if (!known) continue;
      known.compareAtPrice ??= mock.compareAtPrice;
      known.images ??= mock.images;
      known.stock ??= mock.stock;
    }
  }
  migrateShops(state);
  migratePrices(state);
  for (const store of Object.values(state.stores)) {
    if (!store.shopEnabled || store.isTemplate) continue;
    for (const locale of store.locales) {
      if (state.pages[pageKey(store.id, 'cart', locale)]) continue;
      // Reads reload without saving, so these ids and times must come out the same on every load.
      addShopPages(state, store, locale, (slug) => ({
        id: `shop-${store.id}-${slug}-${locale}`,
        createdAt: store.updatedAt,
        createdBy: SYSTEM_ACTOR,
      }));
    }
  }
  cleanShopTitles(state);
  shareLayouts(state);
  for (const store of Object.values(state.stores)) settleHome(state, store);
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

const PLATFORM_PREFIX = 'oms-';
const isPlatformId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(id);

export function createMockData(opts: { statePath?: string } = {}): DataStore {
  const { statePath } = opts;
  let state: State = statePath && existsSync(/*turbopackIgnore: true*/ statePath) ? parse(statePath) : normalize(seededShops());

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
    for (const p of opts.pages ?? []) assertLocale(store, p.locale);
    const chosen = opts.pages && new Set(opts.pages.map((p) => pageKey(storeId, p.slug, p.locale)));
    if (chosen) {
      if (chosen.size === 0 && opts.theme === false && opts.settings === false && !opts.home) throw new ValidationError('Nothing to publish');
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
      homeSlug: homeSlugFor(store, pages, opts.home === false ? undefined : draftHome(state, store)?.slug, live),
      theme: clone(opts.theme === false && live ? live.theme : store.theme),
      settings: clone(opts.settings === false && live ? live.settings : store.settings),
      layouts: clone(opts.layout === false && live?.layouts ? live.layouts : Object.fromEntries(store.locales.map((locale) => [locale, siteLayout(storeId, locale)]))),
      ...(v.currentId === null ? {} : { basedOnId: v.currentId }),
    };
    v.list.push(version);
    v.currentId = version.id;
    touch(store, actor, false, version.createdAt);
    if (inRun) inRun.versionId = version.id;
    else addRun(publishRun(tenantId, storeId, 'publish', actor, version.createdAt, { versionId: version.id }));
    return version;
  };

  const liveHomeSlug = (store: Store, live: PublishVersion) => homeIn(store, live.pages, live.homeSlug);

  const homeSlugFor = (store: Store, pages: PublishVersion['pages'], wanted: string | undefined, live?: PublishVersion) =>
    homeIn(store, pages, wanted, live && liveHomeSlug(store, live));

  const siteLayout = (storeId: string, locale: string): SiteLayout => {
    const store = getStore(storeId);
    const layouts = (store.layouts ??= {});
    return (layouts[locale] ??= fillLayout(store, layoutFrom(draftHeads(state, storeId, locale))));
  };
  const composed = (rev: Revision): Revision => ({ ...rev, data: composePage(siteLayout(rev.storeId, rev.locale), rev.data) });
  const shownIn = (version: PublishVersion, data: PageData, locale: string) => composePage(version.layouts?.[locale] ?? { header: [], footer: [] }, data);

  // A form may send the visitor on to a page of the site; the page must be there, or the visitor would land on a 404.
  const missingFormTargets = (data: PageData, storeId: string, slug: string, locale: string): ValidationIssue[] => {
    const have = new Set(
      Object.keys(state.pages)
        .filter((key) => key.startsWith(`${storeId}\u0000`) && !Object.hasOwn(state.deletedPages, key) && key.endsWith(`\u0000${locale}`))
        .map((key) => key.split('\u0000')[1]!),
    );
    have.add(slug);
    const issues: ValidationIssue[] = [];
    walkNodes(data.content, (node, info) => {
      const to = node.type === 'Form' ? node.props.redirectTo : undefined;
      if (typeof to === 'string' && to !== '' && to !== '/' && !have.has(to.slice(1))) {
        issues.push({ path: `${info.path}.props.redirectTo`, message: 'This page does not exist on your site' });
      }
    });
    return issues;
  };

  // The forms of the other pages of one site and language, as the editor's drafts have them.
  const formsElsewhere = (storeId: string, slug: string, locale: string): SiteForm[] =>
    storePages(storeId)
      .filter((r) => r.locale === locale && r.slug !== slug)
      .flatMap((r) => formsOf(r.data));

  const purgeSubmissions = () => {
    const cutoff = retentionCutoff(Date.now());
    state.formSubmissions = state.formSubmissions.filter((s) => s.createdAt >= cutoff);
  };

  const localeSummaries = (storeId: string): LocaleSummary[] => {
    const store = getStore(storeId);
    const live = liveVersion(storeId);
    return store.locales.map((locale) => ({
      locale,
      name: isSiteLocale(locale) ? LOCALE_NAMES[locale] : locale,
      isDefault: locale === defaultLocaleOf(store),
      pages: storePages(storeId).filter((r) => r.locale === locale).length,
      published: live ? live.pages.filter((p) => p.locale === locale).length : 0,
    }));
  };

  const findForm = (storeId: string, formKey: string, localeHint?: unknown): FormSpec | null => {
    const store = own(state.stores, storeId);
    const live = store && liveVersion(storeId);
    if (!store || !live) return null;
    const found = live.pages.flatMap((page) => formSpecsOf(page.data.content, page.slug, page.locale)).filter((spec) => spec.formKey === formKey);
    const spec = found.find((f) => f.locale === localeHint) ?? found.find((f) => f.locale === defaultLocaleOf(store)) ?? found[0];
    if (!spec) return null;
    const to = spec.redirectTo;
    const there = to === '/' || (to !== undefined && live.pages.some((p) => p.slug === to.slice(1) && p.locale === spec.locale));
    const { redirectTo: _gone, ...rest } = spec;
    return there ? spec : rest;
  };

  const submissionOf = (storeId: string, id: string): FormSubmission => {
    const found = state.formSubmissions.find((s) => s.id === id && s.storeId === storeId);
    if (!found) throw new NotFoundError('Message not found');
    return found;
  };
  const confirmed = (confirm: unknown) => {
    if (confirm !== true) throw new ValidationError('Confirm that you want to delete this');
  };

  const liveData = (storeId: string, slug: string, locale: string) => {
    const live = liveVersion(storeId);
    return live && pageIn(live, slug, locale)?.data;
  };

  // A site that starts selling gets the cart in its ready header. A header built by hand has no ready block and is left alone.
  const showCartInHeader = (layout: SiteLayout | undefined) => {
    let changed = false;
    for (const zone of layout?.header ?? []) {
      if (layoutPartOf(zone) !== 'header' || !Array.isArray(zone.props.children)) continue;
      for (const child of zone.props.children as PageNode[]) {
        if (child.type === 'SiteHeader' && child.props.showCart !== true) {
          child.props.showCart = true;
          changed = true;
        }
      }
    }
    return changed;
  };

  // Adds what a shop cannot do without and returns the pages that are safe to publish right away.
  const ensureShopPages = (store: Store, actor: string, catalogId?: string) => {
    let added = false;
    const publishable: { slug: string; locale: string }[] = [];
    for (const locale of store.locales) {
      if (showCartInHeader(store.layouts?.[locale])) added = true;
      const slug = draftHome(state, store)?.slug ?? 'home';
      const home = draftRevisions(pageKey(store.id, slug, locale))?.at(-1);
      if (home && !JSON.stringify(home.data).includes('"type":"ProductList"')) {
        const clean = isDeepStrictEqual(liveData(store.id, slug, locale), home.data);
        const data = clone(home.data);
        const footerAt = data.content.findIndex((b) => layoutPartOf(b) === 'footer');
        data.content.splice(footerAt === -1 ? data.content.length : footerAt, 0, shopProductList('home-shop-grid', { loadMore: true, pageSize: 6 }));
        newRevision(store.id, slug, locale, data, 'editor', actor);
        added = true;
        if (clean) publishable.push({ slug, locale });
      }
      const at = new Date().toISOString();
      for (const shopSlug of addShopPages(state, store, locale, () => ({ id: crypto.randomUUID(), createdAt: at, createdBy: actor }))) {
        added = true;
        publishable.push({ slug: shopSlug, locale });
      }
    }
    return { added, publishable };
  };

  const productRows = (storeId: string): StoreProduct[] => own(state.storeProducts, storeId) ?? [];
  const sold = (store: Store) => listProducts(store, productRows(store.id), state.products, state.productPrices);
  const shown = (row: StoreProduct) =>
    adminProduct(state.products, row, state.productPrices, siteCurrency(own(state.stores, row.storeId)?.settings));
  const catalogProducts = (collectionId: string) => state.products.filter((p) => p.collectionId === collectionId);

  const addRow = (store: Store, row: StoreProduct) => {
    (state.storeProducts[store.id] ??= []).push(row);
    return row;
  };

  const newLinkedRow = (store: Store, platformProductId: string, values: Partial<StoreProduct> = {}) => {
    const row = addRow(store, {
      ...values,
      id: freeId(platformProductId, productRows(store.id), own(state.retiredProducts, store.id)),
      storeId: store.id,
      platformProductId,
      hidden: false,
    });
    const platform = state.products.find((p) => p.id === platformProductId);
    if (platform) setPrices(state.productPrices, row, startingPrices(platform, siteCurrency(store.settings)));
    return row;
  };

  const newOwnRow = (store: Store, values: Pick<StoreProduct, 'sku' | 'title' | 'description' | 'imageUrl'>, sale: Money, compareAt?: Money) => {
    const row = addRow(store, { ...values, id: `own-${crypto.randomUUID()}`, storeId: store.id, hidden: false });
    setPrices(state.productPrices, row, { sale, ...(compareAt ? { compareAt } : {}) });
    return row;
  };

  const importPlatform = (store: Store, products: Product[]) => {
    const added: StoreProduct[] = [];
    for (const p of products) {
      if (!hasProduct(productRows(store.id), state.products, { sku: p.sku, platformProductId: p.id })) {
        added.push(newLinkedRow(store, p.id));
      }
    }
    return added.map(shown);
  };

  const updateStore = (
    tenantId: string,
    storeId: string,
    patch: { name?: unknown; serveType?: unknown; shopEnabled?: unknown; catalogId?: unknown; catalogIds?: unknown },
    actor: string,
  ) => {
    const store = assertOwner(tenantId, storeId);
    const { name, serveType, shopEnabled, catalogId, catalogIds } = patch;
    if ([name, serveType, shopEnabled, catalogId, catalogIds].every((v) => v === undefined)) throw new ValidationError('Nothing to change');
    if (shopEnabled !== undefined && typeof shopEnabled !== 'boolean') throw new ValidationError('Invalid shopEnabled');
    if (catalogId !== undefined && !isCatalogOrNone(catalogId)) throw new ValidationError('Invalid catalogId');
    const catalogs = catalogList(catalogIds, catalogId);
    if ((catalogId !== undefined || catalogIds !== undefined) && shopEnabled !== true) {
      throw new ValidationError('A catalog is imported when the shop is turned on');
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
    const turnsShopOn = shopEnabled === true && !store.shopEnabled;
    const converts = serveType !== undefined || (shopEnabled === true && store.serveType === 'static');
    const at = new Date().toISOString();
    if (name !== undefined) store.name = trimmed;
    if (shopEnabled === true) delete store.shopDisabled;
    if (shopEnabled === false && store.shopEnabled) store.shopDisabled = true;
    if (shopEnabled !== undefined) store.shopEnabled = shopEnabled;
    if (converts) {
      store.serveType = 'dynamic';
      addRun(convertRun(tenantId, storeId, actor, at));
    }
    for (const id of catalogs) importPlatform(store, catalogProducts(id));
    const pages = turnsShopOn && !store.isTemplate ? ensureShopPages(store, actor, catalogs[0]) : undefined;
    touch(store, actor, pages?.added ?? false, at);
    if (pages?.publishable.length && liveVersion(storeId)) {
      publishVersion(tenantId, storeId, actor, { pages: pages.publishable, theme: false, settings: false, layout: false });
    }
    return store;
  };

  /** `catalogIds` wins over a single `catalogId`; both mean the catalogs imported once when a shop starts. */
  const catalogList = (catalogIds: unknown, catalogId: unknown): string[] => {
    if (catalogIds === undefined) return typeof catalogId === 'string' && catalogId ? [catalogId] : [];
    if (!Array.isArray(catalogIds) || !catalogIds.every((id) => typeof id === 'string' && id !== '' && isCatalogOrNone(id))) {
      throw new ValidationError('Unknown catalog');
    }
    return [...new Set(catalogIds as string[])];
  };

  const isCatalogOrNone = (id: unknown) => id === '' || (typeof id === 'string' && state.catalogs.some((c) => c.id === id));

  const assertShop = (tenantId: string, storeId: string): Store => {
    const store = assertOwner(tenantId, storeId);
    if (!store.shopEnabled) throw new ValidationError('The site has no shop');
    return store;
  };

  const soldRow = (store: Store, productId: string): StoreProduct => {
    const row = sold(store).some((p) => p.id === productId) && productRows(store.id).find((r) => r.id === productId);
    if (!row) throw new NotFoundError(`Product ${productId} not found`);
    return row;
  };

  const importSource = (tenantId: string, storeId: string, sourceStoreId: string) => {
    const store = assertShop(tenantId, storeId);
    const source = assertOwner(tenantId, sourceStoreId);
    if (source.id === store.id) throw new ValidationError('Choose another site');
    return { store, source };
  };

  // Own SKUs are numbered per site, so an own product is a copy of another only when the name matches too.
  const isHere = (store: Store, donor: { sku: string; name: string; platformProductId?: string }) =>
    donor.platformProductId
      ? hasProduct(productRows(store.id), state.products, donor)
      : sold(store).some((p) => p.sku.toLowerCase() === donor.sku.toLowerCase() && p.name === donor.name);

  const assertPlatform = (tenantId: string) => {
    if (tenantId !== PLATFORM_TENANT) throw new ForbiddenError('Only the platform tenant can manage templates');
  };

  // A soft-deleted page keeps its revisions under its key; every draft read goes through these two.
  const draftRevisions = (key: string): Revision[] | undefined =>
    Object.hasOwn(state.deletedPages, key) ? undefined : own(state.pages, key);

  const assertLocale = (store: Store, locale: unknown) => {
    if (typeof locale !== 'string' || !store.locales.includes(locale)) throw new ValidationError('This language is not on your site');
  };

  const latest = (storeId: string, slug: string, locale: string): Revision => {
    assertLocale(getStore(storeId), locale);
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
  ): Store => {
    const now = new Date().toISOString();
    const store: Store = {
      id: crypto.randomUUID(),
      tenantId,
      name,
      isTemplate,
      subdomain,
      theme: from ? clone(from.theme) : clone(DEFAULT_THEME),
      settings: from ? clone(from.settings) : settingsOrDefault(undefined),
      locales: from ? [...from.locales] : [DEFAULT_LOCALE],
      shopEnabled: from?.shopEnabled ?? false,
      supportsShop: from ? from.supportsShop || (isTemplate && from.shopEnabled) : false,
      serveType: from?.serveType ?? 'dynamic',
      tier,
      updatedAt: now,
      updatedBy: actor,
      draftChangedAt: now,
    };
    store.layouts = Object.fromEntries(store.locales.map((locale) => [locale, fillLayout(store, from ? clone(siteLayout(from.id, locale)) : { header: [], footer: [] })]));
    state.stores[store.id] = store;
    state.versions[store.id] = { list: [], currentId: null };
    return store;
  };

  // A site that has no home page yet takes the one of the site its pages came from.
  const adoptHome = (store: Store, from: Store) => {
    const slug = draftHome(state, from)?.slug;
    store.homePageId ??= homeCandidates(state, store).find((p) => p.slug === slug)?.id;
    settleHome(state, store);
  };

  const copyTemplatePages = (storeId: string, templateId: string, actor: string) => {
    const store = getStore(storeId);
    // A shop that was read again meanwhile already has its standard pages (delivery, contact...), and one of them would
    // otherwise count as the home; only a page called `home` is one the site had before the template came.
    const hadHome = homeCandidates(state, store).some((p) => p.slug === 'home');
    for (const rev of storePages(templateId)) {
      if (state.pages[pageKey(storeId, rev.slug, rev.locale)]) continue;
      newRevision(storeId, rev.slug, rev.locale, clone(rev.data), 'template', actor);
    }
    if (!hadHome) delete store.homePageId;
    adoptHome(store, getStore(templateId));
  };

  // A site that has no 404 page of its own gets the standard one, so a missing address looks like the site.
  const ensureNotFoundPage = (store: Store, actor: string) => {
    const locale = defaultLocaleOf(store);
    const key = pageKey(store.id, NOT_FOUND_SLUG, locale);
    if (state.pages[key] || Object.hasOwn(state.deletedPages, key)) return;
    newRevision(store.id, NOT_FOUND_SLUG, locale, notFoundPageData({ header: [], footer: [] }, locale, store.shopEnabled === true), 'template', actor);
  };

  const pageIn = (version: PublishVersion, slug: string, locale: string) =>
    version.pages.find((p) => p.slug === slug && p.locale === locale);

  const isHomeChanged = (store: Store) => {
    const live = liveVersion(store.id);
    return !live || liveHomeSlug(store, live) !== draftHome(state, store)?.slug;
  };

  const summarizePages = (storeId: string): PageSummary[] => {
    const store = getStore(storeId);
    const home = draftHome(state, store)?.slug;
    const v = own(state.versions, storeId);
    const live = v?.list.find((x) => x.id === v.currentId);
    const chain = live ? v!.list.filter((x) => x.number <= live.number).sort((a, b) => b.number - a.number) : [];
    const since = (slug: string, locale: string, data: PageData) => {
      let number = live!.number;
      for (const x of chain) {
        const page = pageIn(x, slug, locale);
        if (!page || !isDeepStrictEqual(shownIn(x, page.data, locale), data)) break;
        number = x.number;
      }
      return number;
    };
    const liveHome = live && liveHomeSlug(store, live);
    const marks = (slug: string, locale: string) => ({
      ...(slug === home && locale === defaultLocaleOf(store) ? { home: true as const } : {}),
      ...(slug === liveHome && locale === defaultLocaleOf(store) ? { liveHome: true as const } : {}),
    });
    const drafts = storePages(storeId).map((r): PageSummary => {
      const published = live && pageIn(live, r.slug, r.locale);
      return {
        slug: r.slug,
        locale: r.locale,
        title: r.data.root.props.title ?? r.slug,
        ...(isSystemSlug(r.slug) ? { system: true as const } : {}),
        ...marks(r.slug, r.locale),
        status: !published
          ? 'new'
          : isDeepStrictEqual(shownIn(live!, published.data, r.locale), composePage(siteLayout(storeId, r.locale), r.data))
            ? 'published'
            : 'changed',
        version: published ? since(r.slug, r.locale, shownIn(live!, published.data, r.locale)) : null,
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
          ...(isSystemSlug(p.slug) ? { system: true as const } : {}),
          ...(p.slug === liveHome && p.locale === defaultLocaleOf(store) ? { liveHome: true as const } : {}),
          status: 'removed',
          version: since(p.slug, p.locale, shownIn(live!, p.data, p.locale)),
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
          const shopEnabled = i.shopEnabled ?? template.supportsShop;
          const serveType = shopEnabled ? 'dynamic' : 'static';
          assertTierFits(serveType, i.tier ?? 'shared');
          if (i.catalogId !== undefined && !isCatalogOrNone(i.catalogId)) throw new ValidationError('Unknown catalog');
          const catalogs = catalogList(i.catalogIds, i.catalogId);
          if (catalogs.length > 0 && !shopEnabled) throw new ValidationError('A site without a shop has no catalog');
          if (Object.values(state.stores).some((s) => s.subdomain === i.subdomain)) {
            throw new ConflictError(`Subdomain ${i.subdomain} is taken`);
          }
          const store = newStoreRecord(tenantId, i.name, false, i.skipClone ? '' : i.subdomain, actor, template, i.tier);
          Object.assign(store, { shopEnabled, serveType });
          for (const id of catalogs) importPlatform(store, catalogProducts(id));
          if (!i.skipClone) {
            copyTemplatePages(store.id, template.id, actor);
            ensureNotFoundPage(store, actor);
            if (shopEnabled) ensureShopPages(store, actor, catalogs[0]);
          }
          return store;
        }),

      cloneTemplate: (tenantId, storeId, templateId, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const template = own(state.stores, templateId);
          if (!template?.isTemplate) throw new NotFoundError(`Template ${templateId} not found`);
          copyTemplatePages(storeId, template.id, actor);
          if (!store.isTemplate) ensureNotFoundPage(store, actor);
          if (store.shopEnabled && !store.isTemplate) ensureShopPages(store, actor);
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

      updateTheme: (tenantId, storeId, theme, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const parsed = parseTheme(theme);
          if (!parsed.ok) {
            const first = parsed.issues[0]!;
            throw new ValidationError(first.path ? `${first.path}: ${first.message}` : first.message);
          }
          const at = new Date().toISOString();
          store.theme = parsed.theme;
          addRun(themeRun(tenantId, storeId, actor, at));
          touch(store, actor, false, at);
          return store;
        }),

      updateSettings: (tenantId, storeId, patch, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const parsed = parseSettingsPatch(patch);
          if (!parsed.ok) throw new ValidationError(parsed.error);
          if (isEmptyPatch(parsed.value)) throw new ValidationError('Nothing to change');
          const { currency } = parsed.value;
          if (currency !== undefined && (currency ?? DEFAULT_CURRENCY) !== siteCurrency(store.settings) && state.orders.some((o) => o.storeId === storeId)) {
            throw new ConflictError('This site already has orders, so its currency cannot be changed. Create a new site if you need another currency');
          }
          const at = new Date().toISOString();
          store.settings = applySettingsPatch(store.settings, parsed.value);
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
          state.productPrices = state.productPrices.filter((p) => p.storeId !== storeId);
          delete state.retiredProducts[storeId];
          state.formSubmissions = state.formSubmissions.filter((s) => s.storeId !== storeId);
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
                  isHomeChanged(s),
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
          settleHome(state, tpl);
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
          adoptHome(tpl, source);
          return tpl;
        }),
    },

    pages: {
      create: (tenantId, storeId, i, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          assertLocale(store, i.locale);
          const template = i.templateId === undefined ? undefined : PAGE_TEMPLATES.find((t) => t.id === i.templateId);
          if (i.templateId !== undefined && !template) throw new ValidationError('Unknown page template');
          const title = i.title?.trim() || template?.title;
          if (!title) throw new ValidationError('A page needs a title');
          const slug =
            i.slug ??
            template?.slug ??
            freeSlug(slugify(title), (s) => RESERVED_SLUGS.has(s) || isLocaleLikeSlug(s) || state.pages[pageKey(storeId, s, i.locale)] !== undefined);
          assertSlug(slug);
          const key = pageKey(storeId, slug, i.locale);
          if (draftRevisions(key)) {
            throw new ConflictError(slug === NOT_FOUND_SLUG ? 'This site already has a 404 page' : `Page ${slug}/${i.locale} already exists`);
          }
          delete state.deletedPages[key];
          touch(store, actor, true);
          const data = { content: template ? templateBlocks(template) : [], root: { props: { title } } };
          const rev = newRevision(storeId, slug, i.locale, data, 'editor', actor);
          settleHome(state, store);
          return composed(rev);
        }),

      rename: (tenantId, storeId, slug, locale, patch, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          let rev = latest(storeId, slug, locale);
          const title = patch.title?.trim();
          if (patch.title !== undefined && !title) throw new ValidationError('A page needs a title');
          const next = patch.slug === undefined ? slug : slugify(patch.slug);
          if (next !== slug) {
            if (slug === 'home' || slug === NOT_FOUND_SLUG || isSystemSlug(slug)) throw new ValidationError('This page keeps its address');
            if (own(state.versions, storeId)?.list.some((v) => pageIn(v, slug, locale))) {
              throw new ValidationError('A published page keeps its address');
            }
            assertSlug(next);
            const from = pageKey(storeId, slug, locale);
            const to = pageKey(storeId, next, locale);
            if (state.pages[to]) throw new ConflictError(`Page ${next}/${locale} already exists`);
            state.pages[to] = state.pages[from]!.map((r) => ({ ...r, slug: next }));
            delete state.pages[from];
            delete state.deletedPages[to];
            rev = state.pages[to]!.at(-1)!;
          }
          if (title && title !== rev.data.root.props.title) {
            const data = clone(rev.data);
            data.root.props.title = title;
            rev = newRevision(storeId, next, locale, data, 'editor', actor);
          }
          touch(store, actor, true);
          return composed(rev);
        }),

      duplicate: (tenantId, storeId, slug, locale, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (isSystemSlug(slug) || RESERVED_SLUGS.has(slug)) throw new ValidationError('A system page cannot be duplicated');
          const source = latest(storeId, slug, locale);
          // A deleted page keeps its key, so its slug is not free either
          let copy = '';
          for (let n = 1; !copy || state.pages[pageKey(storeId, copy, locale)]; n++) {
            const suffix = n === 1 ? '-copy' : `-copy-${n}`;
            copy = `${slug.slice(0, 60 - suffix.length)}${suffix}`;
          }
          const data = clone(source.data);
          data.root.props.title = `${data.root.props.title ?? slug} (Copy)`;
          const taken = formsElsewhere(storeId, copy, locale).map((f) => f.name);
          walkNodes(data.content, (node) => {
            if (node.type !== 'Form') return;
            const props = node.props as { id: string; displayName?: string };
            props.id = `form-${crypto.randomUUID().replace(/-/g, '')}`;
            props.displayName = freeFormName([...taken, ...formsOf(data).map((f) => f.name)], props.displayName?.trim() || undefined);
            taken.push(props.displayName);
          });
          touch(store, actor, true);
          return composed(newRevision(storeId, copy, locale, data, 'editor', actor));
        }),

      remove: (tenantId, storeId, slug, locale, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (slug === draftHome(state, store)?.slug) throw new ValidationError('The home page cannot be removed');
          if (isSystemSlug(slug)) throw new ValidationError('A system page cannot be removed');
          latest(storeId, slug, locale);
          state.deletedPages[pageKey(storeId, slug, locale)] = true;
          settleHome(state, store);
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
          settleHome(state, store);
          touch(store, actor, true, rev.createdAt);
          const revisionNumber = from ? { from: from.number, to: rev.number } : undefined;
          addRun(restoreRun(tenantId, storeId, actor, rev.createdAt, { revisionId: rev.id, revisionNumber }));
          return composed(rev);
        }),

      setHome: (tenantId, storeId, slug, actor = SYSTEM_ACTOR) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (!canBeHome(slug)) throw new ValidationError('This page cannot be the home page');
          const page = homeCandidates(state, store).find((p) => p.slug === slug);
          if (!page) throw new NotFoundError(`Page ${slug} not found`);
          if (page.id === store.homePageId) return;
          store.homePageId = page.id;
          touch(store, actor, true);
        }),

      publishedHome: (storeId) =>
        read(() => {
          const live = liveVersion(storeId);
          return (live && liveHomeSlug(getStore(storeId), live)) ?? null;
        }),

      list: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return summarizePages(storeId);
        }),

      getDraft: (tenantId, storeId, slug, locale) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return composed(latest(storeId, slug, locale));
        }),

      saveDraft: (tenantId, storeId, slug, locale, data, source, actor = SYSTEM_ACTOR, opts = {}) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const before = latest(storeId, slug, locale);
          const others = formsElsewhere(storeId, slug, locale);
          const named = clone(data) as PageData;
          if (Array.isArray(named?.content)) nameBlankForms(named, before.data, others);
          const result = validatePage(named);
          if (!result.ok) throw new ValidationError('Invalid page data', result.issues);
          const clash = formNameIssues(result.data, before.data, others);
          if (clash.length) throw new ValidationError('Two forms have the same name', clash);
          const foreign = foreignMediaIssues(result.data.content, tenantId, storeId);
          if (foreign.length) throw new ValidationError('Invalid page data', foreign);
          const missing = isSystemSlug(slug) ? missingBlocks(slug, result.data) : [];
          if (missing.length) throw new ValidationError(`This page cannot be saved without: ${missing.join(', ')}`);
          const goneTo = missingFormTargets(result.data, storeId, slug, locale);
          if (goneTo.length) throw new ValidationError('This page does not exist on your site', goneTo);
          // A save replaces the shared header and footer with the page's own, never removes them. A generated page does so
          // only when asked: otherwise one generation would restyle the whole site.
          const leads = source !== 'agent_generated' || opts.setsLayout === true;
          const layout = siteLayout(storeId, locale);
          const frame = layoutOf(result.data.content);
          for (const part of ['header', 'footer'] as const) {
            if (frame[part].length && (leads || !layout[part].length)) layout[part] = clone(frame[part]);
          }
          touch(store, actor, true);
          return composed(newRevision(storeId, slug, locale, bodyOf(result.data), source, actor));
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
          return composed(findRevision(storeId, revisionId, page));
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
          return composed(rev);
        }),

      getPublished: (storeId, slug, locale) =>
        read(() => {
          const v = own(state.versions, storeId);
          const version = v?.list.find((x) => x.id === v.currentId);
          const wanted = version && !slug ? liveHomeSlug(getStore(storeId), version) : slug;
          const page = version?.pages.find((p) => p.slug === wanted && p.locale === locale);
          return version && page ? { data: shownIn(version, page.data, locale), theme: version.theme, settings: version.settings, versionId: version.id } : null;
        }),

      getLiveSettings: (storeId) => read(() => {
        const version = liveVersion(storeId);
        return version ? settingsOrDefault(version.settings) : null;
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
            else if (!isDeepStrictEqual(shownIn(from!, was.data, p.locale), shownIn(to, p.data, p.locale))) pages.push({ slug: p.slug, locale: p.locale, change: 'changed' });
          }
          for (const p of before) {
            if (!pageIn(to, p.slug, p.locale)) pages.push({ slug: p.slug, locale: p.locale, change: 'removed' });
          }
          pages.sort((a, b) => a.slug.localeCompare(b.slug) || a.locale.localeCompare(b.locale));
          const store = getStore(storeId);
          return {
            ...(from && liveHomeSlug(store, from) !== liveHomeSlug(store, to) ? { home: 'changed' as const } : {}),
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
          const { price, compareAt, ...content } = fields;
          const currency = siteCurrency(store.settings);
          return shown(
            newOwnRow(store, { sku, description, imageUrl, ...content }, { amount: price, currency }, compareAt === undefined ? undefined : { amount: compareAt, currency }),
          );
        }),

      updateProduct: (tenantId, storeId, productId, patch) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const row = soldRow(store, productId);
          const platform = state.products.find((p) => p.id === row.platformProductId);
          const { rest, ...split } = splitPricePatch(patch, siteCurrency(store.settings));
          if ('price' in split && split.price === null) throw new ValidationError('A product needs a price');
          applyPatch(row, platform, rest);
          if ('price' in split) setPrices(state.productPrices, row, split.price ?? null);
          return shown(row);
        }),

      unlinkProduct: (tenantId, storeId, productId) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const row = soldRow(store, productId);
          if (!row.platformProductId) throw new ConflictError(`Product ${productId} is not linked to the platform`);
          const { name: title, description, imageUrl, price, compareAt } = shown(row);
          const sku = nextOwnSku(takenSkus(productRows(store.id), state.products));
          Object.assign(row, { title, description, imageUrl, sku });
          setPrices(state.productPrices, row, { sale: price, ...(compareAt ? { compareAt } : {}) });
          delete row.platformProductId;
          return shown(row);
        }),

      removeProduct: (tenantId, storeId, productId) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const row = soldRow(store, productId);
          // A linked product may be imported again under the same id; an own id is never reused.
          if (!row.platformProductId) (state.retiredProducts[store.id] ??= {})[row.id] = shown(row).name;
          state.storeProducts[store.id] = productRows(store.id).filter((r) => r !== row);
          state.productPrices = state.productPrices.filter((p) => p.storeId !== store.id || p.productId !== row.id);
        }),

      setPlatformSource: (tenantId, storeId, source) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (source !== null) {
            if (!store.shopEnabled) throw new ValidationError('The site has no shop');
            if (!isPlatformId(source.workgroupId) || !isPlatformId(source.collectionId)) throw new ValidationError('Invalid platform collection');
            store.platformSource = { workgroupId: source.workgroupId, collectionId: source.collectionId };
          } else {
            delete store.platformSource;
          }
          return store;
        }),

      syncPlatform: (tenantId, storeId, items) =>
        write(() => {
          const store = assertShop(tenantId, storeId);
          const source = store.platformSource;
          if (!source) throw new ValidationError('The site has no platform collection');
          const currency = siteCurrency(store.settings);
          const counts = { added: 0, updated: 0, removed: 0 };
          const seen = new Set<string>();
          for (const item of items) {
            if (!isPlatformId(item.id) || !(item.price > 0)) continue;
            const id = PLATFORM_PREFIX + item.id;
            seen.add(id);
            const platform: Product = { id, collectionId: PLATFORM_PREFIX + source.collectionId, sku: item.sku, name: item.name, description: '', price: item.price, imageUrl: productPictureFor(id) };
            const known = state.products.find((p) => p.id === id);
            let changed = false;
            if (!known) state.products.push(platform);
            else if (known.sku !== item.sku || known.name !== item.name || known.price !== item.price || known.collectionId !== platform.collectionId) {
              Object.assign(known, { sku: item.sku, name: item.name, price: item.price, collectionId: platform.collectionId });
              changed = true;
            }
            const row = productRows(store.id).find((r) => r.platformProductId === id);
            if (!row) {
              newLinkedRow(store, id);
              counts.added += 1;
              continue;
            }
            const sale = state.productPrices.find((p) => p.storeId === store.id && p.productId === row.id && p.type === 'SALE');
            if (sale?.money.amount !== item.price) {
              setPrices(state.productPrices, row, startingPrices(platform, currency));
              changed = true;
            }
            if (changed) counts.updated += 1;
          }
          const gone = productRows(store.id).filter((r) => r.platformProductId?.startsWith(PLATFORM_PREFIX) && !seen.has(r.platformProductId));
          if (gone.length > 0) {
            state.storeProducts[store.id] = productRows(store.id).filter((r) => !gone.includes(r));
            state.productPrices = state.productPrices.filter((p) => p.storeId !== store.id || !gone.some((r) => r.id === p.productId));
            counts.removed = gone.length;
          }
          return counts;
        }),

      platformProducts: (tenantId, storeId) =>
        read(() => {
          const rows = productRows(assertOwner(tenantId, storeId).id);
          return state.products.map((p) => ({
            ...p,
            onSite: hasProduct(rows, state.products, { sku: p.sku, platformProductId: p.id }),
          }));
        }),

      importCatalogs: (tenantId, storeId, catalogIds) =>
        write(() => {
          const store = assertShop(tenantId, storeId);
          const wanted = parseIds(catalogIds).map((id) => {
            if (!state.catalogs.some((c) => c.id === id)) throw new NotFoundError(`Catalog ${id} not found`);
            return id;
          });
          return importPlatform(store, wanted.flatMap(catalogProducts));
        }),

      addPlatformProducts: (tenantId, storeId, productIds) =>
        write(() => {
          const store = assertShop(tenantId, storeId);
          const wanted = parseIds(productIds).map((id) => {
            const product = state.products.find((p) => p.id === id);
            if (!product) throw new NotFoundError(`Product ${id} not found`);
            return product;
          });
          return importPlatform(store, wanted);
        }),

      importable: (tenantId, storeId, sourceStoreId) =>
        read(() => {
          const { store, source } = importSource(tenantId, storeId, sourceStoreId);
          return sold(source).map(({ catalogId: _, platform: __, custom: ___, ...p }) => ({ ...p, onSite: isHere(store, p) }));
        }),

      importProducts: (tenantId, storeId, sourceStoreId, productIds) =>
        write(() => {
          const { store, source } = importSource(tenantId, storeId, sourceStoreId);
          const donors = parseIds(productIds).map((id) => {
            const donor = sold(source).find((p) => p.id === id);
            if (!donor) throw new NotFoundError(`Product ${id} not found`);
            return donor;
          });
          const added: StoreProduct[] = [];
          for (const donor of donors) {
            if (isHere(store, donor)) continue;
            if (donor.platformProductId) {
              const row = newLinkedRow(store, donor.platformProductId, donor.custom);
              setPrices(state.productPrices, row, { sale: donor.price, ...(donor.compareAt ? { compareAt: donor.compareAt } : {}) });
              added.push(row);
              continue;
            }
            const taken = takenSkus(productRows(store.id), state.products);
            const { name: title, description, imageUrl, price, compareAt } = donor;
            const sku = taken.has(donor.sku.toLowerCase()) ? nextOwnSku(taken) : donor.sku;
            added.push(newOwnRow(store, { sku, title, description, imageUrl }, price, compareAt));
          }
          return added.map(shown);
        }),

      placeOrder: (tenantId, storeId, input) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const { customer, lines } = parseOrderInput(input);
          const products = sold(store);
          const priced = lines.map((line) => {
            const p = products.find((x) => x.id === line.productId);
            if (!p) {
              const name =
                own(own(state.retiredProducts, storeId) ?? {}, line.productId) ??
                state.products.find((x) => x.id === line.productId)?.name;
              throw new ValidationError(`${name ?? 'A product in your cart'} is no longer available`);
            }
            if (!p.visible) throw new ValidationError(`${p.name} is not available`);
            if (p.stock === 0) throw new ValidationError(`${p.name} is out of stock`);
            return { productId: p.id, name: p.name, price: p.price.amount, quantity: line.quantity };
          });
          const sum = priced.reduce((acc, l) => acc + l.price * l.quantity, 0);
          const number = 1 + Math.max(0, ...state.orders.filter((o) => o.storeId === storeId).map((o) => o.number));
          const order: Order = {
            id: crypto.randomUUID(),
            token: crypto.randomUUID(),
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

      order: (tenantId, storeId, token) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return state.orders.find((o) => o.storeId === storeId && o.token === token) ?? null;
        }),

      orders: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return state.orders.filter((o) => o.storeId === storeId).reverse();
        }),
    },

    locales: {
      list: (tenantId, storeId) =>
        read(() => {
          assertOwner(tenantId, storeId);
          return localeSummaries(storeId);
        }),

      add: (tenantId, storeId, input) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          const { locale, copyFrom } = (typeof input === 'object' && input !== null ? input : {}) as { locale?: unknown; copyFrom?: unknown };
          if (!isSiteLocale(locale)) throw new ValidationError('This language is not supported');
          if (store.locales.includes(locale)) throw new ValidationError('This language is already on your site');
          if (store.locales.length >= MAX_SITE_LOCALES) throw new ValidationError(`A site can have at most ${MAX_SITE_LOCALES} languages`);
          const from = defaultLocaleOf(store);
          const layouts = (store.layouts ??= {});
          layouts[locale] = clone(siteLayout(storeId, from));
          if (copyFrom === true) {
            for (const rev of storePages(storeId).filter((r) => r.locale === from)) {
              newRevision(storeId, rev.slug, locale, clone(rev.data), 'template', SYSTEM_ACTOR);
            }
          } else {
            const frame = { header: [], footer: [] };
            if (store.shopEnabled) {
              for (const slug of Object.keys(SYSTEM_PAGE_PATHS) as SystemPageSlug[]) {
                newRevision(storeId, slug, locale, systemPageData(slug, frame, locale), 'template', SYSTEM_ACTOR);
              }
            }
            newRevision(storeId, NOT_FOUND_SLUG, locale, notFoundPageData(frame, locale, store.shopEnabled === true), 'template', SYSTEM_ACTOR);
          }
          store.locales.push(locale);
          touch(store, SYSTEM_ACTOR, true);
          return localeSummaries(storeId);
        }),

      setDefault: (tenantId, storeId, locale) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          if (!isSiteLocale(locale)) throw new ValidationError('This language is not supported');
          assertLocale(store, locale);
          const wanted = store.locales.indexOf(locale);
          if (wanted === 0) return localeSummaries(storeId);
          const home = homeCandidates(state, { ...store, locales: [locale] });
          const slug = draftHome(state, store)?.slug;
          const there = home.find((p) => p.slug === slug) ?? home.find((p) => p.slug === 'home') ?? home[0];
          if (!there) throw new ValidationError('Create the home page in this language first');
          const live = liveVersion(storeId);
          if (live && !pageIn(live, there.slug, locale)) throw new ValidationError('Publish the home page in this language first');
          store.locales = [locale, ...store.locales.filter((l) => l !== locale)];
          store.homePageId = there.id;
          settleHome(state, store);
          touch(store, SYSTEM_ACTOR, true);
          return localeSummaries(storeId);
        }),

      remove: (tenantId, storeId, locale, confirm) =>
        write(() => {
          const store = assertOwner(tenantId, storeId);
          assertLocale(store, locale);
          if (confirm !== true) throw new ValidationError('Confirm that you want to delete this');
          if (locale === defaultLocaleOf(store)) throw new ValidationError('Make another language the default before removing this one');
          for (const key of Object.keys(state.pages)) {
            if (key.startsWith(`${storeId}\u0000`) && key.endsWith(`\u0000${locale as string}`)) {
              delete state.pages[key];
              delete state.deletedPages[key];
            }
          }
          for (const version of own(state.versions, storeId)?.list ?? []) {
            version.pages = version.pages.filter((p) => p.locale !== locale);
            if (version.layouts) delete version.layouts[locale as string];
          }
          delete store.layouts?.[locale as string];
          store.locales = store.locales.filter((l) => l !== locale);
          touch(store, SYSTEM_ACTOR, true);
          return localeSummaries(storeId);
        }),
    },

    forms: {
      spec: (storeId, formKey, locale) => read(() => findForm(storeId, formKey, locale)),

      submit: (storeId, formKey, input) =>
        write(() => {
          const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
          const spec = findForm(storeId, formKey, raw.locale);
          if (!spec) throw new NotFoundError('Form not found');
          const store = getStore(storeId);
          const spam = raw.spam === true;
          const content = spam ? {} : checkValues(spec, raw.values);
          purgeSubmissions();
          state.formSubmissions.push({
            id: crypto.randomUUID(),
            tenantId: store.tenantId,
            storeId,
            createdAt: new Date().toISOString(),
            formKey: spec.formKey,
            formName: spec.formName,
            pageSlug: spec.pageSlug,
            locale: spec.locale,
            status: spam ? 'SPAM' : 'NEW',
            content,
            metadata: cleanMetadata(raw.metadata),
          });
          return { spec };
        }),

      list: (tenantId, storeId, query = {}) =>
        write(() => {
          assertOwner(tenantId, storeId);
          purgeSubmissions();
          const mine = state.formSubmissions.filter((s) => s.storeId === storeId).reverse();
          const shown = mine.filter((s) => (query.formKey === undefined || s.formKey === query.formKey) && (query.status === undefined || s.status === query.status));
          const offset = Math.max(0, Math.trunc(query.offset ?? 0));
          const limit = Math.min(200, Math.max(1, Math.trunc(query.limit ?? 50)));
          const forms = new Map<string, { formKey: string; formName: string; count: number }>();
          for (const s of mine) forms.set(s.formKey, { formKey: s.formKey, formName: forms.get(s.formKey)?.formName ?? s.formName, count: (forms.get(s.formKey)?.count ?? 0) + 1 });
          return { items: shown.slice(offset, offset + limit), total: shown.length, forms: [...forms.values()] };
        }),

      open: (tenantId, storeId, id) =>
        write(() => {
          assertOwner(tenantId, storeId);
          const found = submissionOf(storeId, id);
          if (found.status === 'NEW') found.status = 'READ';
          return found;
        }),

      setStatus: (tenantId, storeId, id, status) =>
        write(() => {
          assertOwner(tenantId, storeId);
          if (!(SUBMISSION_STATUSES as readonly string[]).includes(status)) throw new ValidationError('Choose New, Read, Archived or Spam');
          const found = submissionOf(storeId, id);
          found.status = status;
          return found;
        }),

      remove: (tenantId, storeId, id, confirm) =>
        write(() => {
          assertOwner(tenantId, storeId);
          confirmed(confirm);
          const found = submissionOf(storeId, id);
          state.formSubmissions = state.formSubmissions.filter((s) => s !== found);
        }),

      removeForm: (tenantId, storeId, formKey, confirm) =>
        write(() => {
          assertOwner(tenantId, storeId);
          confirmed(confirm);
          state.formSubmissions = state.formSubmissions.filter((s) => !(s.storeId === storeId && s.formKey === formKey));
        }),
    },
  };
}
