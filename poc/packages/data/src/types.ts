import type { PageData, ValidationIssue } from '@poc/block-schema';
import type { StepName, StepStatus } from './jobs';

export type { PageData, ValidationIssue };

export const PLATFORM_TENANT = 'platform';

export interface Store {
  id: string;
  tenantId: string;
  name: string;
  isTemplate: boolean;
  subdomain: string;
  theme: Record<string, string>;
  locales: string[];
  collectionId: string;
  serveType: ServeType;
  /** Always 'shared' for a static site. */
  tier: Tier;
  updatedAt: string;
  updatedBy: string;
  /** Last change to pages or theme; the draft differs from the live version when this is newer than it. */
  draftChangedAt: string;
}

/** Draft against the live version: `removed` is still live but deleted from the draft. */
export type PageStatus = 'published' | 'changed' | 'new' | 'removed';

export interface PageSummary {
  slug: string;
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
  data: PageData;
  source: 'editor' | 'agent_generated' | 'template';
  createdAt: string;
  /** Absent on revisions saved before authors were recorded. */
  createdBy?: string;
}

export interface PublishVersion {
  id: string;
  storeId: string;
  /** Sequential per store from 1; a rollback reuses a version and never takes a number. */
  number: number;
  createdAt: string;
  createdBy: string;
  pages: { slug: string; locale: string; data: PageData }[];
  theme: Record<string, string>;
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
}

export interface Product {
  id: string;
  collectionId: string;
  name: string;
  price: number;
  imageUrl: string;
}

export type Tier = 'shared' | 'dedicated';
export const TIERS: readonly Tier[] = ['shared', 'dedicated'];
export type ServeType = 'dynamic' | 'static';
export type DeploymentProfile = 'static-edge' | 'dynamic-shared' | 'dynamic-dedicated';

export const profileOf = (store: Pick<Store, 'serveType' | 'tier'>): DeploymentProfile =>
  store.serveType === 'static' ? 'static-edge' : `dynamic-${store.tier}`;

export type RunKind = 'provision' | 'publish' | 'rollback' | 'migrate' | 'subdomain' | 'convert';
export type MigrateStepName = 'prepare_pool' | 'switch_routing' | 'release_pool';
export type SubdomainStepName = 'assign_subdomain' | 'release_subdomain';
export type ConvertStepName = 'convert';
export type RunStepName = StepName | MigrateStepName | SubdomainStepName | ConvertStepName;

/** One entry of a store's run journal: a provisioning attempt, a publish, a rollback, a tier migration, a subdomain change or a static site turned dynamic. */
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
     * The store takes the template's serve type.
     */
    create(
      tenantId: string,
      i: { name: string; subdomain: string; templateId: string; tier?: Tier; skipClone?: boolean },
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
     * and appends a done `convert` run.
     */
    update(tenantId: string, storeId: string, patch: { name?: string; serveType?: ServeType }, actor?: string): Promise<Store>;
    remove(tenantId: string, storeId: string): Promise<void>;
    /** Store summaries for the list view, keyed by store id. */
    summaries(tenantId: string): Promise<Record<string, StoreSummary>>;
    listTemplates(): Promise<Store[]>;
    createTemplate(tenantId: string, i: { name: string }, actor?: string): Promise<Store>;
    saveAsTemplate(tenantId: string, storeId: string, i: { name: string }, actor?: string): Promise<Store>;
  };
  pages: {
    create(
      tenantId: string,
      storeId: string,
      i: { slug: string; locale: string; title: string },
      actor?: string,
    ): Promise<Revision>;
    remove(tenantId: string, storeId: string, slug: string, locale: string, actor?: string): Promise<void>;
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
    ): Promise<Revision>;
    getPublished(
      storeId: string,
      slug: string,
      locale: string,
    ): Promise<{ data: PageData; theme: Record<string, string>; versionId: string } | null>;
  };
  publish: {
    /** Appends a publish run, or with `inRun` sets the version on that run instead. */
    create(tenantId: string, storeId: string, actor?: string, opts?: { inRun?: string }): Promise<PublishVersion>;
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
  catalog: { products(collectionId: string): Promise<Product[]> };
}
