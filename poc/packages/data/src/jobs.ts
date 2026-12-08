import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import type { SeedJob } from './seed';
import { SYSTEM_ACTOR, TIERS, type DataStore, type MigrateStepName, type RunStepName, type Tier } from './types';

export type StepName = 'create_store' | 'clone_pages' | 'assign_subdomain' | 'publish';
export type StepStatus = 'pending' | 'running' | 'done' | 'failed';
export type JobKind = 'provision' | 'migrate';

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
  /** The version the publish step created. */
  versionId?: string;
  steps: { name: RunStepName; status: StepStatus; startedAt?: string; finishedAt?: string; error?: string }[];
}

export interface JobInput {
  name: string;
  subdomain: string;
  templateId: string;
  tier?: Tier;
  failAt?: StepName;
  createdBy?: string;
}

export interface MigrateInput {
  tier: Tier;
  createdBy?: string;
  failAt?: MigrateStepName;
}

export interface JobsApi {
  start(tenantId: string, i: JobInput): Promise<Job>;
  migrate(tenantId: string, storeId: string, i: MigrateInput): Promise<Job>;
  get(tenantId: string, jobId: string): Promise<Job>;
  list(tenantId: string): Promise<Job[]>;
  retry(tenantId: string, jobId: string): Promise<Job>;
  rollback(tenantId: string, jobId: string): Promise<Job>;
}

export const STEP_NAMES: readonly StepName[] = ['create_store', 'clone_pages', 'assign_subdomain', 'publish'];
export const MIGRATE_STEP_NAMES: readonly MigrateStepName[] = ['prepare_pool', 'switch_routing', 'release_pool'];

const STEPS_OF: Record<JobKind, readonly RunStepName[]> = { provision: STEP_NAMES, migrate: MIGRATE_STEP_NAMES };

const SUBDOMAIN_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_NAME = 80;

type ProvisionRecordInput = Omit<JobInput, 'failAt' | 'createdBy'>;
/** `from` is the store's tier when the migration was asked for, so every attempt records the same move. */
type MigrateRecordInput = { from: Tier; tier: Tier };

interface JobRecord {
  job: Job;
  input: ProvisionRecordInput | MigrateRecordInput;
  failAt?: RunStepName;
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

  const stepFns: Record<RunStepName, (rec: JobRecord) => Promise<void>> = {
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
    assign_subdomain: (rec) =>
      data.stores.assignSubdomain(rec.job.tenantId, rec.job.storeId!, provisionInput(rec).subdomain, rec.job.createdBy),
    publish: async ({ job, runId }) => {
      job.versionId = (await data.publish.create(job.tenantId, job.storeId!, job.createdBy, { inRun: runId })).id;
    },
    prepare_pool: async () => {},
    switch_routing: (rec) =>
      data.stores.setTier(rec.job.tenantId, rec.job.storeId!, migration(rec).tier, rec.job.createdBy),
    release_pool: async () => {},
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
      ...(job.kind === 'migrate' ? { tier: { from: migration(rec).from, to: migration(rec).tier } } : {}),
      createdBy: job.createdBy,
      steps,
    });
    rec.runId = run.id;
    rec.attempt = attempt;
  };

  const nextAttemptOf = async (rec: JobRecord) => {
    const { job } = rec;
    // Every step works on the store, so a store removed out of band is provisioned again from the start;
    // a migration has nothing left to move.
    if (job.storeId && !(await storeExists(job.tenantId, job.storeId))) {
      if (job.kind === 'migrate') throw new NotFoundError(`Store ${job.storeId} not found`);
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

  return {
    async start(tenantId, i) {
      const input: unknown = i;
      const { name, subdomain, templateId, tier = 'shared', failAt, createdBy } = (input ?? {}) as Record<string, unknown>;
      if (typeof name !== 'string' || name.trim().length === 0 || name.length > MAX_NAME) {
        throw new ValidationError('Invalid name');
      }
      if (typeof subdomain !== 'string' || !SUBDOMAIN_RE.test(subdomain)) throw new ValidationError('Invalid subdomain');
      if (typeof templateId !== 'string') throw new ValidationError('Invalid templateId');
      if (!TIERS.includes(tier as Tier)) throw new ValidationError('Invalid tier');
      if (failAt !== undefined && !STEP_NAMES.includes(failAt as StepName)) throw new ValidationError('Invalid failAt');
      if (!(await data.stores.listTemplates()).some((t) => t.id === templateId)) {
        throw new NotFoundError(`Template ${templateId} not found`);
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
        input: { name, subdomain, templateId, tier: tier as Tier },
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
      // Under one per-store lock, so two calls for a store cannot both pass the conflict check before either records its job.
      const id = await serialized(`store:${storeId}`, async () => {
        const store = await data.stores.get(tenantId, storeId);
        if (store.isTemplate) throw new ValidationError('A template has no tier to migrate');
        if (store.tier === tier) throw new ValidationError(`Store is already on ${store.tier}`);
        reload();
        const busy = Object.values(records).some(
          (r) => r.job.storeId === storeId && (r.job.status === 'pending' || r.job.status === 'running'),
        );
        if (busy) throw new ConflictError(`Store ${storeId} has a job in progress`);

        const rec: JobRecord = {
          job: {
            id: crypto.randomUUID(),
            kind: 'migrate',
            tenantId,
            storeId,
            status: 'pending',
            createdAt: new Date().toISOString(),
            createdBy: typeof createdBy === 'string' && createdBy ? createdBy : SYSTEM_ACTOR,
            steps: STEPS_OF.migrate.map((n) => ({ name: n, status: 'pending' })),
          },
          input: { from: store.tier, tier: tier as Tier },
          failAt: failAt as MigrateStepName | undefined,
          failAtConsumed: false,
        };
        await startRun(rec);
        records[rec.job.id] = rec;
        save();
        return rec.job.id;
      });
      return serialized(id, () => {
        reload();
        return execute(find(tenantId, id));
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
        if (job.kind === 'migrate') throw new ConflictError('Migration jobs cannot be rolled back');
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
