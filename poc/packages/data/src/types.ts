import type { Money, PageData, SiteTheme, ValidationIssue } from '@msf/block-schema';
import type { StepName, StepStatus } from './jobs';
import type { SiteLayout } from './layout';

export type { Money, PageData, ValidationIssue };

export const PLATFORM_TENANT = 'platform';

/** Empty strings mean the renderer's built-in defaults. */
export interface SiteSettings {
  seo: { titleTemplate: string; description: string };
  /** One of `CURRENCIES` that prices without a currency of their own are in; `UAH` when unset. */
  currency?: string;
  /** One of `TIME_ZONES`; `UTC` when unset. */
  timeZone?: string;
  contact?: { email?: string; phone?: string };
  /** Stored IDs only, already checked; there is no field for code. `searchConsole` is the verification code. */
  analytics?: { ga4Id?: string; gtmId?: string; metaPixelId?: string; searchConsole?: string };
  /** Takes effect from the published version only. */
  maintenance?: { enabled: boolean; text?: string };
}

export interface Store {
  /** The header and footer of each language of the site; missing only in state from before them, which `normalize` fills. */
  layouts?: Record<string, SiteLayout>;
  id: string;
  tenantId: string;
  name: string;
  isTemplate: boolean;
  subdomain: string;
  theme: SiteTheme;
  settings: SiteSettings;
  locales: string[];
  shopEnabled: boolean;
  /** Set while a shop that was turned off stays off. */
  shopDisabled?: boolean;
  /** Meaningful on templates: whether a site made from one may open a shop. */
  supportsShop: boolean;
  serveType: ServeType;
  /** Always 'shared' for a static site. */
  tier: Tier;
  updatedAt: string;
  updatedBy: string;
  /** Last change to pages, theme or settings; the draft differs from the live version when this is newer than it. */
  draftChangedAt: string;
  /** Id of the first revision of the page served at `/`; absent while the site has no page that can be it. */
  homePageId?: string;
  /** The platform collection the shop is built from; its products and prices are read from the platform again and again. */
  platformSource?: PlatformSource;
}

export interface PlatformSource {
  workgroupId: string;
  collectionId: string;
}

/** A product as the platform sells it: a nomenclature with its current price. */
export interface PlatformItem {
  id: string;
  sku: string;
  name: string;
  price: number;
}

/** Draft against the live version: `removed` is still live but deleted from the draft. */
export type PageStatus = 'published' | 'changed' | 'new' | 'removed';

export interface PageSummary {
  slug: string;
  /** Rendered by the storefront for a shop: it can be edited and published but not removed. */
  system?: true;
  /** The page the draft serves at `/`. */
  home?: true;
  /** The page the live version serves at `/`. */
  liveHome?: true;
  locale: string;
  title: string;
  status: PageStatus;
  /** Number of the version where the live page last changed; null for a page that is not live. */
  version: number | null;
  updatedAt: string;
  updatedBy?: string;
}

export interface Revision {
  id: string;
  storeId: string;
  slug: string;
  locale: string;
  /** Sequential per page and locale from 1; the draft has the largest. */
  number: number;
  data: PageData;
  source: 'editor' | 'agent_generated' | 'template' | 'restore';
  /** The revision a restore copied. */
  basedOnId?: string;
  /** Stored: a publish sets 'provision' on every revision it takes, and nothing sets it back. */
  status: 'draft' | 'provision';
  createdAt: string;
  /** Absent on revisions saved before authors were recorded. */
  createdBy?: string;
}

export interface RevisionSummary {
  id: string;
  number: number;
  source: Revision['source'];
  status: Revision['status'];
  basedOnId?: string;
  basedOnNumber?: number;
  createdAt: string;
  createdBy?: string;
  /** The head revision, which is the page's draft. */
  isDraft: boolean;
  /** The revision the live version took for this page. */
  isLive: boolean;
  /** Versions ("0.0.N", oldest first) whose snapshot used this revision, carried-over pages included. */
  versions: string[];
}

export interface PublishVersion {
  id: string;
  storeId: string;
  /** Sequential per store from 1; a rollback reuses a version and never takes a number. */
  number: number;
  createdAt: string;
  createdBy: string;
  /** `revisionId` is absent when a version from an older state file matched no revision. */
  pages: { slug: string; locale: string; data: PageData; revisionId?: string }[];
  theme: SiteTheme;
  settings: SiteSettings;
  /** The header and footer every page of this version wears, by language. */
  layouts?: Record<string, SiteLayout>;
  /** Slug of the page served at `/`; absent in versions published before it could be chosen. */
  homeSlug?: string;
  /** The version that was live when this one was published; absent for the first and for older state files. */
  basedOnId?: string;
}

export interface LocaleSummary {
  locale: string;
  /** The language by its own name. */
  name: string;
  isDefault: boolean;
  /** Draft pages in this language. */
  pages: number;
  /** Pages of this language in the live version. */
  published: number;
}

export interface PublishOptions {
  /** Pages whose head revision goes live; absent means every page. The rest come from the live version. */
  pages?: { slug: string; locale: string }[];
  /** False keeps the live version's theme; absent means the draft theme goes live. */
  theme?: boolean;
  /** False keeps the live version's settings; absent means the draft settings go live. */
  settings?: boolean;
  /** False keeps the live version's header and footer; absent means the draft ones go live. */
  layout?: boolean;
  /** False keeps the live version's home page; absent means the draft one goes live. */
  home?: boolean;
}

/** What switching from the current version to `to` would change. */
export interface VersionDiff {
  from: number;
  to: number;
  pages: { slug: string; locale: string; change: 'changed' | 'added' | 'removed' }[];
  theme: 'same' | 'changed';
  settings: 'same' | 'changed';
  /** Present when the two versions serve different pages at `/`. */
  home?: 'changed';
}

export interface StoreSummary {
  status: 'published' | 'draft';
  publishedVersion: string | null;
  draftVersion: string | null;
  lastPublishedAt: string | null;
  updatedAt: string;
  updatedBy: string;
  serveType: ServeType;
  tier: Tier;
  profile: DeploymentProfile;
  migratingTo: Tier | null;
  /** The draft theme differs from the live version's (true when nothing is live yet). */
  themeChanged: boolean;
  /** The draft settings differ from the live version's (true when nothing is live yet). */
  settingsChanged: boolean;
  /** The draft home page differs from the live version's (true when nothing is live yet). */
  homeChanged: boolean;
}

export interface Product {
  id: string;
  collectionId: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  /** The price before a sale. */
  compareAtPrice?: number;
  /** Every photo, the main one first; absent when there is only `imageUrl`. */
  images?: string[];
  /** Units left; absent when stock is not tracked. */
  stock?: number;
}

export interface Catalog {
  id: string;
  name: string;
}

/** One product of one site. */
export interface StoreProduct {
  /** Unchanged by unlinking. */
  id: string;
  storeId: string;
  /** Set while linked; unique within a site. */
  platformProductId?: string;
  /** Own products only; a linked one reads the platform's. */
  sku?: string;
  /** For a linked product, unset `title`, `description` and `imageUrl` follow the platform. */
  title?: string;
  description?: string;
  imageUrl?: string;
  hidden: boolean;
}

export type PriceType = 'SALE' | 'COMPARE_AT';

/** A price a site set for one of its products; without one a linked product shows the platform's. */
export interface ProductPrice {
  id: string;
  storeId: string;
  productId: string;
  type: PriceType;
  money: Money;
}

export interface ShopProduct {
  id: string;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  /** The resolved amount, in `currency`. */
  price: number;
  currency: string;
  visible: boolean;
  compareAtPrice?: number;
  images?: string[];
  stock?: number;
}

export interface AdminProduct extends Omit<ShopProduct, 'price' | 'compareAtPrice' | 'currency'> {
  price: Money;
  compareAt?: Money;
  /** Catalog of the linked platform product; '' for an own one. */
  catalogId: string;
  /** Absent on an own product. */
  platformProductId?: string;
  /** What a linked product shows where it sets nothing itself. */
  platform?: { title: string; description: string; imageUrl: string };
  /** The values a linked product sets itself. */
  custom: { title?: string; description?: string; imageUrl?: string };
}

export interface PlatformOffer extends Product {
  onSite: boolean;
}

export interface ImportOffer extends Omit<AdminProduct, 'catalogId' | 'platform' | 'custom'> {
  platformProductId?: string;
  onSite: boolean;
}

export interface OrderLine {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  /** The secret part of the order's public address. Orders placed before it existed have none. */
  token?: string;
  number: number;
  tenantId: string;
  storeId: string;
  createdAt: string;
  customer: { name: string; phone: string };
  lines: OrderLine[];
  total: number;
}

export const SUBMISSION_STATUSES = ['NEW', 'READ', 'ARCHIVED', 'SPAM'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/** What a form of the published site accepts, read from its page. */
export interface FormField {
  name: string;
  label: string;
  kind: 'text' | 'email' | 'tel' | 'number' | 'multiline' | 'select' | 'switcher' | 'checkbox';
  required: boolean;
  options?: string[];
  min?: number;
  max?: number;
}

export interface FormSpec {
  formKey: string;
  formName: string;
  pageSlug: string;
  locale: string;
  successMessage: string;
  errorMessage: string;
  /** A page of the site to go to after sending; left out when the published site no longer has it. */
  redirectTo?: string;
  fields: FormField[];
}

export type FormValues = Record<string, string | boolean>;

/** Personal data too: kept short, with the visitor's address left out. */
export interface FormSubmissionMetadata {
  referrer?: string;
  userAgent?: string;
}

export interface FormSubmission {
  id: string;
  tenantId: string;
  storeId: string;
  createdAt: string;
  formKey: string;
  formName: string;
  pageSlug: string;
  locale: string;
  status: SubmissionStatus;
  content: FormValues;
  metadata: FormSubmissionMetadata;
}

export interface SubmissionQuery {
  formKey?: string;
  status?: SubmissionStatus;
  limit?: number;
  offset?: number;
}

export type Tier = 'shared' | 'dedicated';
export const TIERS: readonly Tier[] = ['shared', 'dedicated'];
export type ServeType = 'dynamic' | 'static';
export type DeploymentProfile = 'static-edge' | 'dynamic-shared' | 'dynamic-dedicated';

export const profileOf = (store: Pick<Store, 'serveType' | 'tier'>): DeploymentProfile =>
  store.serveType === 'static' ? 'static-edge' : `dynamic-${store.tier}`;

export type RunKind = 'provision' | 'publish' | 'rollback' | 'migrate' | 'subdomain' | 'convert' | 'restore_revision' | 'theme' | 'settings';
export type MigrateStepName = 'prepare_pool' | 'switch_routing' | 'release_pool';
export type SubdomainStepName = 'assign_subdomain' | 'release_subdomain';
export type ConvertStepName = 'convert';
export type RestoreStepName = 'restore_revision';
export type ThemeStepName = 'theme';
export type SettingsStepName = 'settings';
export type RunStepName = StepName | 'publish' | MigrateStepName | SubdomainStepName | ConvertStepName | RestoreStepName | ThemeStepName | SettingsStepName;

/**
 * One entry of a store's run journal: a provisioning attempt, a publish, a rollback, a tier migration,
 * a subdomain change, a static site turned dynamic, a page revision restored or the site theme changed.
 */
export interface RunRecord {
  id: string;
  tenantId: string;
  storeId?: string;
  kind: RunKind;
  status: 'pending' | 'running' | 'done' | 'failed' | 'rolled_back';
  attempt: number;
  jobId?: string;
  versionId?: string;
  /** The version that was live before a rollback. */
  fromVersionId?: string;
  tier?: { from: Tier; to: Tier };
  /** `from` is '' for a store that had no subdomain. */
  subdomain?: { from: string; to: string };
  /** The revision a restore created. */
  revisionId?: string;
  /** A restore: the number of the revision copied and of the new one. */
  revisionNumber?: { from: number; to: number };
  createdAt: string;
  createdBy: string;
  finishedAt?: string;
  steps: { name: RunStepName; status: StepStatus; startedAt?: string; finishedAt?: string; error?: string }[];
}

export type RunInput = Omit<RunRecord, 'id' | 'tenantId' | 'createdAt' | 'status'> & { status?: RunRecord['status'] };

/** Actor recorded when a caller does not name one. */
export const SYSTEM_ACTOR = 'system';

export interface DataStore {
  domains: { resolve(host: string): Promise<{ storeId: string; tenantId: string } | null> };
  stores: {
    list(tenantId: string): Promise<Store[]>;
    get(tenantId: string, storeId: string): Promise<Store>;
    /** Owner lookup for callers already authorized for this exact store (a verified preview token). */
    ownerOf(storeId: string): Promise<string>;
    /**
     * With `skipClone` the store gets neither the template pages nor a registered domain; the subdomain is only validated.
     */
    create(
      tenantId: string,
      i: {
        name: string;
        subdomain: string;
        templateId: string;
        tier?: Tier;
        skipClone?: boolean;
        /** Defaults to whether the template supports a shop. A shop is served dynamically, any other site statically. */
        shopEnabled?: boolean;
        /** Imported once into a new shop; absent or empty starts it empty. */
        catalogId?: string;
        /** Several catalogs at once; wins over `catalogId`. */
        catalogIds?: string[];
      },
      actor?: string,
    ): Promise<Store>;
    /** Copies template pages the store does not have yet; pages already present are left untouched. */
    cloneTemplate(tenantId: string, storeId: string, templateId: string, actor?: string): Promise<void>;
    /** Registers `<subdomain>.localhost`; idempotent for the same store. */
    assignSubdomain(tenantId: string, storeId: string, subdomain: string, actor?: string): Promise<void>;
    /** A static site cannot leave the shared tier. */
    setTier(tenantId: string, storeId: string, tier: Tier, actor?: string): Promise<void>;
    /** The name is trimmed and must be 1–100 characters. */
    rename(tenantId: string, storeId: string, name: string, actor?: string): Promise<Store>;
    /**
     * Validates the whole patch before changing anything. `serveType` only goes from 'static' to 'dynamic'
     * and appends a done `convert` run. `catalogId` comes only with `shopEnabled: true` and is imported once.
     */
    update(tenantId: string, storeId: string, patch: { name?: string; serveType?: ServeType; shopEnabled?: boolean; catalogId?: string; catalogIds?: string[] }, actor?: string): Promise<Store>;
    /**
     * Replaces the draft theme as a whole after `parseTheme` accepts it (a `ValidationError` names the field and the rule)
     * and appends a done `theme` run. The live version keeps its theme until a publish.
     */
    updateTheme(tenantId: string, storeId: string, theme: SiteTheme, actor?: string): Promise<Store>;
    /**
     * Merges a partial settings object (`seo`, `currency`, `timeZone`, `contact`, `analytics`, `maintenance`) into the
     * draft settings per field (an empty string clears one; rules in `parseSettingsPatch`) and appends a done
     * `settings` run that holds no values. At least one field is required. A currency change is a `ConflictError`
     * once the site has an order. The live version keeps its settings until a publish.
     */
    updateSettings(tenantId: string, storeId: string, patch: unknown, actor?: string): Promise<Store>;
    remove(tenantId: string, storeId: string): Promise<void>;
    /** Store summaries for the list view, keyed by store id. */
    summaries(tenantId: string): Promise<Record<string, StoreSummary>>;
    listTemplates(): Promise<Store[]>;
    createTemplate(tenantId: string, i: { name: string }, actor?: string): Promise<Store>;
    saveAsTemplate(tenantId: string, storeId: string, i: { name: string }, actor?: string): Promise<Store>;
  };
  pages: {
    /**
     * Without `slug` a free one is made of the title (`about-us`, `about-us-2`, ...). `templateId` starts the page with
     * that template's blocks and, without `title`, takes its title; otherwise the page is empty.
     */
    create(
      tenantId: string,
      storeId: string,
      i: { slug?: string; locale: string; title?: string; templateId?: string },
      actor?: string,
    ): Promise<Revision>;
    /**
     * Changes the title (a new revision) and/or the slug. A published page, the home page and a system page keep
     * their address.
     */
    rename(
      tenantId: string,
      storeId: string,
      slug: string,
      locale: string,
      patch: { slug?: string; title?: string },
      actor?: string,
    ): Promise<Revision>;
    /** Soft delete: the revisions are kept and the page leaves the draft; it stays live until the next publish. */
    remove(tenantId: string, storeId: string, slug: string, locale: string, actor?: string): Promise<void>;
    /**
     * Brings back a page deleted from the draft that is still in the live version: a new head revision (`restore`) copies the
     * live revision and the deletion mark is cleared. 404 for any other page, including one deleted and no longer live.
     */
    restorePage(tenantId: string, storeId: string, slug: string, locale: string, actor?: string): Promise<Revision>;
    /**
     * Copies the page's blocks and settings to a free slug (`<slug>-copy`, `-copy-2`, ...). A system page cannot be copied.
     */
    duplicate(tenantId: string, storeId: string, slug: string, locale: string, actor?: string): Promise<Revision>;
    /**
     * Makes the page the one served at `/` from the next publish on; no page changes its address or blocks.
     * A system page and the 404 page cannot be the home page.
     */
    setHome(tenantId: string, storeId: string, slug: string, actor?: string): Promise<void>;
    /** Slug of the page the live version serves at `/`, or null when nothing is live. */
    publishedHome(storeId: string): Promise<string | null>;
    /** Draft pages in creation order, then pages deleted from the draft that are still live. */
    list(tenantId: string, storeId: string): Promise<PageSummary[]>;
    getDraft(tenantId: string, storeId: string, slug: string, locale: string): Promise<Revision>;
    saveDraft(
      tenantId: string,
      storeId: string,
      slug: string,
      locale: string,
      data: unknown,
      source: Revision['source'],
      actor?: string,
      /** The page's header and footer become the site's. A generated page does not do that unless this says so. */
      opts?: { setsLayout?: boolean },
    ): Promise<Revision>;
    /** Newest first, without page data. */
    listRevisions(tenantId: string, storeId: string, slug: string, locale: string): Promise<RevisionSummary[]>;
    /** With `page`, a revision of another page of the store is not found either. */
    getRevision(
      tenantId: string,
      storeId: string,
      revisionId: string,
      page?: { slug: string; locale: string },
    ): Promise<Revision>;
    /**
     * Copies the revision's data into a new draft revision and appends a done `restore_revision` run; nothing is published.
     * Conflict when `basedOnId` is given and is not the page's head revision.
     */
    restoreRevision(
      tenantId: string,
      storeId: string,
      revisionId: string,
      actor?: string,
      opts?: { basedOnId?: string; page?: { slug: string; locale: string } },
    ): Promise<Revision>;
    /** An empty `slug` is the page the live version serves at `/`. */
    getPublished(
      storeId: string,
      slug: string,
      locale: string,
    ): Promise<{ data: PageData; theme: SiteTheme; settings: SiteSettings; versionId: string } | null>;
    /** The settings of the live version; null while nothing is published. Public like `getPublished`: no tenant. */
    getLiveSettings(storeId: string): Promise<SiteSettings | null>;
  };
  publish: {
    /** Appends a publish run, or with `inRun` sets the version on that run instead. */
    create(
      tenantId: string,
      storeId: string,
      actor?: string,
      opts?: PublishOptions & { inRun?: string },
    ): Promise<PublishVersion>;
    /** Pages, theme and settings of `versionId` compared with the current version; 404 for an unknown version. */
    diff(tenantId: string, storeId: string, versionId: string): Promise<VersionDiff>;
    /** Switches the current version; 409 when `versionId` is already the current one. */
    rollback(tenantId: string, storeId: string, versionId: string, actor?: string): Promise<void>;
    list(tenantId: string, storeId: string): Promise<PublishVersion[]>;
    /** Id of the live version, or null when the store was never published. */
    current(tenantId: string, storeId: string): Promise<string | null>;
  };
  runs: {
    /** `status` defaults to `running`. */
    start(tenantId: string, run: RunInput): Promise<RunRecord>;
    /** Shallow merge: `steps` replaces the whole list. */
    update(
      tenantId: string,
      runId: string,
      patch: Partial<Pick<RunRecord, 'storeId' | 'status' | 'finishedAt' | 'versionId' | 'steps'>>,
    ): Promise<RunRecord>;
    /** Newest first; without `storeId`, every run of the tenant. */
    list(tenantId: string, storeId?: string): Promise<RunRecord[]>;
  };
  catalog: {
    list(): Promise<Catalog[]>;
    products(collectionId: string): Promise<Product[]>;
  };
  shop: {
    /** Every product of the shop, hidden ones included; empty for a site without a shop. */
    products(tenantId: string, storeId: string): Promise<AdminProduct[]>;
    /** The SKU an own product would get now. */
    nextSku(tenantId: string, storeId: string): Promise<string>;
    /** `input` is `{ title, price, description?, imageUrl?, sku? }`. */
    createProduct(tenantId: string, storeId: string, input: unknown): Promise<AdminProduct>;
    /**
     * `patch` is `{ title?, description?, imageUrl?, hidden?, price? }`. On a linked product an empty or platform value
     * follows the platform again. `price` is `{ amount, compareAt?: number | null, currency? }` or a bare amount; `null`
     * drops the site's prices of a linked product and is refused for an own one.
     */
    updateProduct(tenantId: string, storeId: string, productId: string, patch: unknown): Promise<AdminProduct>;
    /** Turns a linked product of this site into an own one with a new SKU. */
    unlinkProduct(tenantId: string, storeId: string, productId: string): Promise<AdminProduct>;
    removeProduct(tenantId: string, storeId: string, productId: string): Promise<void>;
    platformProducts(tenantId: string, storeId: string): Promise<PlatformOffer[]>;
    /** Binds the shop to a platform collection, or unbinds it with `null`. Rows already synced stay until the next sync. */
    setPlatformSource(tenantId: string, storeId: string, source: PlatformSource | null): Promise<Store>;
    /**
     * Makes the shop's platform-sourced products equal to `items`: adds the new, follows changes of name, SKU and price,
     * removes what left the collection. Own products and products of another origin are not touched.
     */
    syncPlatform(tenantId: string, storeId: string, items: PlatformItem[]): Promise<{ added: number; updated: number; removed: number }>;
    /** The imports below skip a product the site has by platform id or SKU; the result holds what was added. */
    importCatalogs(tenantId: string, storeId: string, catalogIds: unknown): Promise<AdminProduct[]>;
    addPlatformProducts(tenantId: string, storeId: string, productIds: unknown): Promise<AdminProduct[]>;
    /** Products of another site of the same tenant. */
    importable(tenantId: string, storeId: string, sourceStoreId: string): Promise<ImportOffer[]>;
    /** A linked product stays linked and starts with the other site's values; an own one is always copied. */
    importProducts(tenantId: string, storeId: string, sourceStoreId: string, productIds: unknown): Promise<AdminProduct[]>;
    /**
     * `input` is `{ name, phone, lines: { productId, quantity }[] }`; any price in it is ignored. Every line is checked
     * before the order is written. A hidden or deleted product is refused with its name.
     */
    placeOrder(tenantId: string, storeId: string, input: unknown): Promise<Order>;
    order(tenantId: string, storeId: string, token: string): Promise<Order | null>;
    /** Newest first. */
    orders(tenantId: string, storeId: string): Promise<Order[]>;
  };
  locales: {
    list(tenantId: string, storeId: string): Promise<LocaleSummary[]>;
    /** `input` is `{ locale, copyFrom? }`: a language from the supported list, with a copy of the default language's pages and header and footer when `copyFrom` is true. Nothing goes live until it is published. */
    add(tenantId: string, storeId: string, input: unknown): Promise<LocaleSummary[]>;
    /** The language needs a home page, published when the site is live; the addresses without a prefix then show it. */
    setDefault(tenantId: string, storeId: string, locale: unknown): Promise<LocaleSummary[]>;
    /** Erases the language's drafts and what was published in it; `confirm` must be exactly `true`, and the default language stays. */
    remove(tenantId: string, storeId: string, locale: unknown, confirm: unknown): Promise<LocaleSummary[]>;
  };

  forms: {
    /** The form of the published site with this key, or none: the key alone never reaches a draft or another site. */
    spec(storeId: string, formKey: string, locale?: string): Promise<FormSpec | null>;
    /**
     * `input` is `{ values, spam?, locale?, metadata? }`. The values are checked against the published form and only its
     * own fields are kept; a spam catch is kept as spam with no values. Throws a message per field, never the values.
     */
    submit(storeId: string, formKey: string, input: unknown): Promise<{ spec: FormSpec }>;
    /** Newest first; a message older than twelve months is erased first. */
    list(tenantId: string, storeId: string, query?: SubmissionQuery): Promise<{ items: FormSubmission[]; total: number; forms: { formKey: string; formName: string; count: number }[] }>;
    /** Opening a new message marks it read. */
    open(tenantId: string, storeId: string, id: string): Promise<FormSubmission>;
    setStatus(tenantId: string, storeId: string, id: string, status: SubmissionStatus): Promise<FormSubmission>;
    /** Both deletions need `confirm` to be exactly `true`. */
    remove(tenantId: string, storeId: string, id: string, confirm: true): Promise<void>;
    removeForm(tenantId: string, storeId: string, formKey: string, confirm: true): Promise<void>;
  };
}
