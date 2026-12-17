import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import type { SeedJob } from './seed';
import {
  SYSTEM_ACTOR,
  TIERS,
  type DataStore,
  type MigrateStepName,
  type RunRecord,
  type Store,
  type SubdomainStepName,
  type Tier,
} from './types';

export type StepName = 'create_store' | 'clone_pages' | 'assign_subdomain';
export type StepStatus = 'pending' | 'running' | 'done' | 'failed';
export type JobKind = 'provision' | 'migrate' | 'subdomain';
export type JobStepName = StepName | MigrateStepName | SubdomainStepName;

export interface Job {
  id: string;
  kind: JobKind;
  tenantId: string;
  storeId?: string;
  status: 'pending' | 'running' | 'failed' | 'done' | 'rolled_back';
  createdAt: string;
  createdBy: string;
  /** Set when the job last stopped running: done, failed or rolled back. */
  finishedAt?: string;
  /** Only on a job saved before new sites stopped being published on creation; no step sets it now. */
  versionId?: string;
  /** Set on a subdomain job; `from` is '' for a store that had no subdomain. */
  subdomain?: { from: string; to: string };
  steps: { name: JobStepName; status: StepStatus; startedAt?: string; finishedAt?: string; error?: string }[];
}

export interface JobInput {
  name: string;
  subdomain: string;
  templateId: string;
  tier?: Tier;
  shopEnabled?: boolean;
  catalogId?: string;
  catalogIds?: string[];
  failAt?: StepName;
  createdBy?: string;
}

export interface MigrateInput {
  tier: Tier;
  createdBy?: string;
  failAt?: MigrateStepName;
}

export interface SubdomainInput {
  subdomain: string;
  createdBy?: string;
  failAt?: SubdomainStepName;
}

export interface JobsApi {
  start(tenantId: string, i: JobInput): Promise<Job>;
  migrate(tenantId: string, storeId: string, i: MigrateInput): Promise<Job>;
  changeSubdomain(tenantId: string, storeId: string, i: SubdomainInput): Promise<Job>;
  get(tenantId: string, jobId: string): Promise<Job>;
  list(tenantId: string): Promise<Job[]>;
  retry(tenantId: string, jobId: string): Promise<Job>;
  rollback(tenantId: string, jobId: string): Promise<Job>;
}

export const STEP_NAMES: readonly StepName[] = ['create_store', 'clone_pages', 'assign_subdomain'];
export const MIGRATE_STEP_NAMES: readonly MigrateStepName[] = ['prepare_pool', 'switch_routing', 'release_pool'];

export const SUBDOMAIN_STEP_NAMES: readonly SubdomainStepName[] = ['assign_subdomain', 'release_subdomain'];

const STEPS_OF: Record<JobKind, readonly JobStepName[]> = {
  provision: STEP_NAMES,
  migrate: MIGRATE_STEP_NAMES,
  subdomain: SUBDOMAIN_STEP_NAMES,
};

const NO_ROLLBACK: Partial<Record<JobKind, string>> = {
  migrate: 'Migration jobs cannot be rolled back',
  subdomain: 'Subdomain jobs cannot be rolled back',
};

const SUBDOMAIN_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_NAME = 80;

type ProvisionRecordInput = Omit<JobInput, 'failAt' | 'createdBy'>;
/** `from` is the store's tier when the migration was asked for, so every attempt records the same move. */
type MigrateRecordInput = { from: Tier; tier: Tier };
type SubdomainRecordInput = { from: string; to: string };

interface JobRecord {
  job: Job;
  input: ProvisionRecordInput | MigrateRecordInput | SubdomainRecordInput;
  failAt?: JobStepName;
  failAtConsumed: boolean;
  /** The journal run of the current attempt; jobs saved before the journal have none. */
  runId?: string;
  attempt?: number;
}

type Records = Record<string, JobRecord>;
type RunPatch = Parameters<DataStore['runs']['update']>[2];

// The job's kind decides the shape of its input.
const provisionInput = (rec: JobRecord) => rec.input as ProvisionRecordInput;
const migration = (rec: JobRecord) => rec.input as MigrateRecordInput;
const subdomainChange = (rec: JobRecord) => rec.input as SubdomainRecordInput;

const runDetail = (rec: JobRecord): Pick<RunRecord, 'tier' | 'subdomain'> => {
  if (rec.job.kind === 'migrate') return { tier: { from: migration(rec).from, to: migration(rec).tier } };
  if (rec.job.kind === 'subdomain') return { subdomain: { ...subdomainChange(rec) } };
  return {};
};

// Job ids come from callers; inherited keys such as __proto__ must never resolve to a record.
const own = <T>(map: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(map, key) ? map[key] : undefined;

/** `seed` fills an empty jobs store: no jobs file yet, or no `statePath`. */
export function createJobs(data: DataStore, opts: { statePath?: string; seed?: SeedJob[] } = {}): JobsApi {
  const file = opts.statePath ? `${opts.statePath}.jobs.json` : undefined;
  let records: Records = Object.create(null) as Records;
  if (opts.seed && !(file && existsSync(/*turbopackIgnore: true*/ file))) {
    for (const { job, input, runId } of opts.seed) {
      records[job.id] = { job: structuredClone(job), input, failAtConsumed: false, runId, attempt: 1 };
    }
  }

  // A record being executed is mutated in place, so a reload must not swap it for a stale parsed copy.
  const inFlight = new Set<string>();

  const reload = () => {
    if (!file || !existsSync(/*turbopackIgnore: true*/ file)) return;
    const fresh: Records = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, 'utf8'));
    for (const rec of Object.values(fresh)) {
      rec.job.kind ??= 'provision';
      rec.job.createdBy ??= SYSTEM_ACTOR;
      rec.job.createdAt ??= rec.job.steps[0]?.startedAt ?? new Date(0).toISOString();
      // A new site stays a draft until its owner publishes it, so a publish step left over from an older file never runs.
      rec.job.steps = rec.job.steps.filter((s) => (s.name as string) !== 'publish' || s.status === 'done');
    }
    for (const id of inFlight) {
      const live = own(records, id);
      if (live) fresh[id] = live;
    }
    records = fresh;
  };
  const save = () => {
    if (!file) return;
    const tmp = `${file}.${process.pid}.tmp`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(tmp, JSON.stringify(records));
    renameSync(tmp, file);
  };

  const find = (tenantId: string, jobId: string): JobRecord => {
    const rec = own(records, jobId);
    if (!rec) throw new NotFoundError(`Job ${jobId} not found`);
    if (rec.job.tenantId !== tenantId) throw new ForbiddenError(`Job ${jobId} belongs to another tenant`);
    return rec;
  };

  // Per-job promise chain: two concurrent retry/rollback calls on one job never interleave their steps.
  const chains = new Map<string, Promise<unknown>>();
  const serialized = <T>(jobId: string, fn: () => Promise<T>): Promise<T> => {
    const run = (chains.get(jobId) ?? Promise.resolve()).then(fn);
    const tail = run.catch(() => undefined);
    chains.set(jobId, tail);
    void tail.then(() => {
      if (chains.get(jobId) === tail) chains.delete(jobId);
    });
    return run;
  };

  const stepFns: Record<JobStepName, (rec: JobRecord) => Promise<void>> = {
    create_store: async (rec) => {
      const { job } = rec;
      if (job.storeId) {
        try {
          await data.stores.get(job.tenantId, job.storeId);
          return;
        } catch (e) {
          if (!(e instanceof NotFoundError)) throw e;
        }
      }
      const store = await data.stores.create(job.tenantId, { ...provisionInput(rec), skipClone: true }, job.createdBy);
      job.storeId = store.id;
    },
    clone_pages: (rec) =>
      data.stores.cloneTemplate(rec.job.tenantId, rec.job.storeId!, provisionInput(rec).templateId, rec.job.createdBy),
    assign_subdomain: async (rec) => {
      const { job } = rec;
      if (job.kind === 'provision' && (await data.stores.get(job.tenantId, job.storeId!)).subdomain) {
        // A subdomain job may have given the store an address since this step failed; a retry must not take it back.
        return;
      }
      const subdomain = job.kind === 'subdomain' ? subdomainChange(rec).to : provisionInput(rec).subdomain;
      await data.stores.assignSubdomain(job.tenantId, job.storeId!, subdomain, job.createdBy);
    },
    prepare_pool: async () => {},
    switch_routing: (rec) =>
      data.stores.setTier(rec.job.tenantId, rec.job.storeId!, migration(rec).tier, rec.job.createdBy),
    release_pool: async () => {},
    // The registry resolves by the store's current subdomain, so the old host is already gone.
    release_subdomain: async () => {},
  };

  // The journal only mirrors the job: a failed update must not fail a done step or strand the job in `running`.
  // The run may also be gone with a store removed out of band. A later update catches up when it can.
  // Any other failure is logged: it is the only trace of a store left with `migratingTo` set.
  const journal = async (tenantId: string, runId: string | undefined, patch: RunPatch) => {
    if (!runId) return;
    await data.runs.update(tenantId, runId, patch).catch((e: unknown) => {
      if (!(e instanceof NotFoundError)) console.warn(`Run ${runId} journal update failed:`, e);
    });
  };

  const sync = async ({ job, runId }: JobRecord) => {
    save();
    const { storeId, status, finishedAt, versionId } = job;
    await journal(job.tenantId, runId, { storeId, status, finishedAt, versionId, steps: structuredClone(job.steps) });
  };

  const storeExists = (tenantId: string, storeId: string) =>
    data.stores.get(tenantId, storeId).then(
      () => true,
      (e: unknown) => {
        if (e instanceof NotFoundError) return false;
        throw e;
      },
    );

  const startRun = async (rec: JobRecord) => {
    const { job } = rec;
    const attempt = (rec.attempt ?? 0) + 1;
    const steps = job.steps.map((s) => (s.status === 'done' ? { ...s } : { name: s.name, status: 'pending' as const }));
    const run = await data.runs.start(job.tenantId, {
      kind: job.kind,
      status: 'pending',
      attempt,
      jobId: job.id,
      storeId: job.storeId,
      ...runDetail(rec),
      createdBy: job.createdBy,
      steps,
    });
    rec.runId = run.id;
    rec.attempt = attempt;
  };

  const nextAttemptOf = async (rec: JobRecord) => {
    const { job } = rec;
    // Every step works on the store, so a store removed out of band is provisioned again from the start;
    // any other job has nothing left to change.
    if (job.storeId && !(await storeExists(job.tenantId, job.storeId))) {
      if (job.kind !== 'provision') throw new NotFoundError(`Store ${job.storeId} not found`);
      delete job.storeId;
      delete job.versionId;
      job.steps = job.steps.map((s) => ({ name: s.name, status: 'pending' }));
    }
    if (!rec.runId) return;
    if (job.status === 'running') {
      await journal(job.tenantId, rec.runId, { status: 'failed', finishedAt: new Date().toISOString() });
    }
    await startRun(rec);
  };

  const execute = async (rec: JobRecord, nextAttempt = false): Promise<Job> => {
    inFlight.add(rec.job.id);
    try {
      if (nextAttempt) await nextAttemptOf(rec);
      return await run(rec);
    } finally {
      inFlight.delete(rec.job.id);
    }
  };

  const run = async (rec: JobRecord): Promise<Job> => {
    const { job } = rec;
    job.status = 'running';
    delete job.finishedAt;
    await sync(rec);
    for (const step of job.steps) {
      if (step.status === 'done') continue;
      step.status = 'running';
      step.startedAt = new Date().toISOString();
      delete step.finishedAt;
      delete step.error;
      await sync(rec);
      try {
        if (rec.failAt === step.name && !rec.failAtConsumed) {
          rec.failAtConsumed = true;
          throw new Error(`Injected failure at ${step.name}`);
        }
        await stepFns[step.name](rec);
        step.status = 'done';
        step.finishedAt = new Date().toISOString();
        await sync(rec);
      } catch (e) {
        step.status = 'failed';
        step.finishedAt = new Date().toISOString();
        step.error = e instanceof Error ? e.message : 'Step failed';
        job.status = 'failed';
        job.finishedAt = step.finishedAt;
        await sync(rec);
        return structuredClone(job);
      }
    }
    job.status = 'done';
    job.finishedAt = new Date().toISOString();
    await sync(rec);
    return structuredClone(job);
  };

  /** `check` validates the request against the store and returns the job's input. */
  const startStoreJob = async (
    tenantId: string,
    storeId: string,
    kind: 'migrate' | 'subdomain',
    { createdBy, failAt }: { createdBy: unknown; failAt: unknown },
    check: (store: Store) => Promise<MigrateRecordInput | SubdomainRecordInput>,
  ): Promise<Job> => {
    // Under one per-store lock, so two calls for a store cannot both pass the conflict check before either records its job.
    const id = await serialized(`store:${storeId}`, async () => {
      const input = await check(await data.stores.get(tenantId, storeId));
      reload();
      const busy = Object.values(records).some(
        (r) => r.job.storeId === storeId && (r.job.status === 'pending' || r.job.status === 'running'),
      );
      if (busy) throw new ConflictError(`Store ${storeId} has a job in progress`);

      const rec: JobRecord = {
        job: {
          id: crypto.randomUUID(),
          kind,
          tenantId,
          storeId,
          status: 'pending',
          createdAt: new Date().toISOString(),
          createdBy: typeof createdBy === 'string' && createdBy ? createdBy : SYSTEM_ACTOR,
          steps: STEPS_OF[kind].map((n) => ({ name: n, status: 'pending' })),
        },
        input,
        failAt: failAt as JobStepName | undefined,
        failAtConsumed: false,
      };
      const { subdomain } = runDetail(rec);
      if (subdomain) rec.job.subdomain = subdomain;
      await startRun(rec);
      records[rec.job.id] = rec;
      save();
      return rec.job.id;
    });
    return serialized(id, () => {
      reload();
      return execute(find(tenantId, id));
    });
  };

  return {
    async start(tenantId, i) {
      const input: unknown = i;
      const { name, subdomain, templateId, tier = 'shared', failAt, createdBy, shopEnabled: wanted, catalogId, catalogIds } = (input ?? {}) as Record<string, unknown>;
      if (typeof name !== 'string' || name.trim().length === 0 || name.length > MAX_NAME) {
        throw new ValidationError('Invalid name');
      }
      if (typeof subdomain !== 'string' || !SUBDOMAIN_RE.test(subdomain)) throw new ValidationError('Invalid subdomain');
      if (typeof templateId !== 'string') throw new ValidationError('Invalid templateId');
      if (!TIERS.includes(tier as Tier)) throw new ValidationError('Invalid tier');
      if (wanted !== undefined && typeof wanted !== 'boolean') throw new ValidationError('Invalid shopEnabled');
      if (catalogId !== undefined && typeof catalogId !== 'string') throw new ValidationError('Invalid catalogId');
      if (typeof catalogId === 'string' && catalogId !== '' && !(await data.catalog.list()).some((c) => c.id === catalogId)) {
        throw new ValidationError('Unknown catalog');
      }
      if (catalogIds !== undefined) {
        const known = (await data.catalog.list()).map((c) => c.id);
        if (!Array.isArray(catalogIds) || !catalogIds.every((id) => typeof id === 'string' && known.includes(id))) {
          throw new ValidationError('Unknown catalog');
        }
      }
      if (failAt !== undefined && !STEP_NAMES.includes(failAt as StepName)) throw new ValidationError('Invalid failAt');
      const template = (await data.stores.listTemplates()).find((t) => t.id === templateId);
      if (!template) throw new NotFoundError(`Template ${templateId} not found`);
      const shopEnabled = (wanted as boolean | undefined) ?? template.supportsShop;
      if (!shopEnabled && tier !== 'shared') {
        throw new ValidationError('A static site has no dedicated pool');
      }
      if ((catalogId || (Array.isArray(catalogIds) && catalogIds.length > 0)) && !shopEnabled) {
        throw new ValidationError('A site without a shop has no catalog');
      }
      if (await data.domains.resolve(`${subdomain}.localhost`)) throw new ConflictError(`Subdomain ${subdomain} is taken`);

      reload();
      const id = crypto.randomUUID();
      const rec: JobRecord = {
        job: {
          id,
          kind: 'provision',
          tenantId,
          status: 'pending',
          createdAt: new Date().toISOString(),
          createdBy: typeof createdBy === 'string' && createdBy ? createdBy : SYSTEM_ACTOR,
          steps: STEPS_OF.provision.map((n) => ({ name: n, status: 'pending' })),
        },
        input: {
          name,
          subdomain,
          templateId,
          tier: tier as Tier,
          shopEnabled,
          ...(typeof catalogId === 'string' ? { catalogId } : {}),
          ...(Array.isArray(catalogIds) ? { catalogIds: [...new Set(catalogIds as string[])] } : {}),
        },
        failAt: failAt as StepName | undefined,
        failAtConsumed: false,
      };
      await startRun(rec);
      records[id] = rec;
      save();
      return serialized(id, () => {
        reload();
        return execute(find(tenantId, id));
      });
    },

    async migrate(tenantId, storeId, i) {
      const input: unknown = i;
      const { tier, failAt, createdBy } = (input ?? {}) as Record<string, unknown>;
      if (!TIERS.includes(tier as Tier)) throw new ValidationError('Invalid tier');
      if (failAt !== undefined && !MIGRATE_STEP_NAMES.includes(failAt as MigrateStepName)) {
        throw new ValidationError('Invalid failAt');
      }
      return startStoreJob(tenantId, storeId, 'migrate', { createdBy, failAt }, async (store) => {
        if (store.isTemplate) throw new ValidationError('A template has no tier to migrate');
        if (store.serveType === 'static') throw new ConflictError('A static site runs on the static edge');
        if (store.tier === tier) throw new ValidationError(`Store is already on ${store.tier}`);
        return { from: store.tier, tier: tier as Tier };
      });
    },

    async changeSubdomain(tenantId, storeId, i) {
      const input: unknown = i;
      const { subdomain, failAt, createdBy } = (input ?? {}) as Record<string, unknown>;
      if (typeof subdomain !== 'string' || !SUBDOMAIN_RE.test(subdomain)) throw new ValidationError('Invalid subdomain');
      if (failAt !== undefined && !SUBDOMAIN_STEP_NAMES.includes(failAt as SubdomainStepName)) {
        throw new ValidationError('Invalid failAt');
      }
      return startStoreJob(tenantId, storeId, 'subdomain', { createdBy, failAt }, async (store) => {
        if (store.isTemplate) throw new ValidationError('A template has no subdomain');
        if (store.subdomain === subdomain) throw new ConflictError(`Store already has subdomain ${subdomain}`);
        if (await data.domains.resolve(`${subdomain}.localhost`)) throw new ConflictError(`Subdomain ${subdomain} is taken`);
        return { from: store.subdomain, to: subdomain };
      });
    },

    async get(tenantId, jobId) {
      reload();
      return structuredClone(find(tenantId, jobId).job);
    },

    async list(tenantId) {
      reload();
      return Object.values(records)
        .filter((r) => r.job.tenantId === tenantId)
        .map((r) => structuredClone(r.job));
    },

    async retry(tenantId, jobId) {
      reload();
      find(tenantId, jobId);
      return serialized(jobId, async () => {
        reload();
        const rec = find(tenantId, jobId);
        if (rec.job.status === 'done') return structuredClone(rec.job);
        if (rec.job.status === 'rolled_back') throw new ConflictError(`Job ${jobId} was rolled back`);
        return execute(rec, true);
      });
    },

    async rollback(tenantId, jobId) {
      reload();
      find(tenantId, jobId);
      return serialized(jobId, async () => {
        reload();
        const rec = find(tenantId, jobId);
        const { job } = rec;
        const refusal = NO_ROLLBACK[job.kind];
        if (refusal) throw new ConflictError(refusal);
        if (job.status === 'rolled_back') return structuredClone(job);
        if (job.status === 'running') throw new ConflictError(`Job ${jobId} is running`);
        const finishedAt = new Date().toISOString();
        inFlight.add(jobId);
        try {
          // Removing the store deletes its runs, so the run is closed first.
          await journal(tenantId, rec.runId, { status: 'rolled_back', finishedAt });
          if (job.storeId) {
            await data.stores.remove(tenantId, job.storeId).catch((e: unknown) => {
              if (!(e instanceof NotFoundError)) throw e;
            });
          }
        } finally {
          inFlight.delete(jobId);
        }
        job.status = 'rolled_back';
        job.finishedAt = finishedAt;
        save();
        return structuredClone(job);
      });
    },
  };
}
