import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import type { DataStore } from './types';

export type StepName = 'create_store' | 'clone_pages' | 'assign_subdomain' | 'publish';
export type StepStatus = 'pending' | 'running' | 'done' | 'failed';

export interface Job {
  id: string;
  tenantId: string;
  storeId?: string;
  status: 'pending' | 'running' | 'failed' | 'done' | 'rolled_back';
  steps: { name: StepName; status: StepStatus; startedAt?: string; error?: string }[];
}

export interface JobInput {
  name: string;
  subdomain: string;
  templateId: string;
  failAt?: StepName;
}

export interface JobsApi {
  start(tenantId: string, i: JobInput): Promise<Job>;
  get(tenantId: string, jobId: string): Promise<Job>;
  list(tenantId: string): Promise<Job[]>;
  retry(tenantId: string, jobId: string): Promise<Job>;
  rollback(tenantId: string, jobId: string): Promise<Job>;
}

export const STEP_NAMES: readonly StepName[] = ['create_store', 'clone_pages', 'assign_subdomain', 'publish'];

const SUBDOMAIN_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_NAME = 80;

interface JobRecord {
  job: Job;
  input: Omit<JobInput, 'failAt'>;
  failAt?: StepName;
  failAtConsumed: boolean;
}

type Records = Record<string, JobRecord>;

// Job ids come from callers; inherited keys such as __proto__ must never resolve to a record.
const own = <T>(map: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(map, key) ? map[key] : undefined;

export function createJobs(data: DataStore, opts: { statePath?: string } = {}): JobsApi {
  const file = opts.statePath ? `${opts.statePath}.jobs.json` : undefined;
  let records: Records = Object.create(null) as Records;

  // A record being executed is mutated in place, so a reload must not swap it for a stale parsed copy.
  const inFlight = new Set<string>();

  const reload = () => {
    if (!file || !existsSync(/*turbopackIgnore: true*/ file)) return;
    const fresh: Records = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, 'utf8'));
    for (const id of inFlight) {
      const live = own(records, id);
      if (live) fresh[id] = live;
    }
    records = fresh;
  };
  const save = () => {
    if (!file) return;
    const tmp = `${file}.${process.pid}.tmp`;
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

  const stepFns: Record<StepName, (rec: JobRecord) => Promise<void>> = {
    create_store: async ({ job, input }) => {
      if (job.storeId) {
        try {
          await data.stores.get(job.tenantId, job.storeId);
          return;
        } catch (e) {
          if (!(e instanceof NotFoundError)) throw e;
        }
      }
      const store = await data.stores.create(job.tenantId, { ...input, skipClone: true });
      job.storeId = store.id;
    },
    clone_pages: ({ job, input }) => data.stores.cloneTemplate(job.tenantId, job.storeId!, input.templateId),
    assign_subdomain: ({ job, input }) => data.stores.assignSubdomain(job.tenantId, job.storeId!, input.subdomain),
    publish: async ({ job }) => {
      await data.publish.create(job.tenantId, job.storeId!);
    },
  };

  const execute = async (rec: JobRecord): Promise<Job> => {
    inFlight.add(rec.job.id);
    try {
      return await run(rec);
    } finally {
      inFlight.delete(rec.job.id);
    }
  };

  const run = async (rec: JobRecord): Promise<Job> => {
    const { job } = rec;
    job.status = 'running';
    save();
    for (const step of job.steps) {
      if (step.status === 'done') continue;
      step.status = 'running';
      step.startedAt = new Date().toISOString();
      delete step.error;
      save();
      try {
        if (rec.failAt === step.name && !rec.failAtConsumed) {
          rec.failAtConsumed = true;
          throw new Error(`Injected failure at ${step.name}`);
        }
        await stepFns[step.name](rec);
        step.status = 'done';
        save();
      } catch (e) {
        step.status = 'failed';
        step.error = e instanceof Error ? e.message : 'Step failed';
        job.status = 'failed';
        save();
        return structuredClone(job);
      }
    }
    job.status = 'done';
    save();
    return structuredClone(job);
  };

  return {
    async start(tenantId, i) {
      const input: unknown = i;
      const { name, subdomain, templateId, failAt } = (input ?? {}) as Record<string, unknown>;
      if (typeof name !== 'string' || name.trim().length === 0 || name.length > MAX_NAME) {
        throw new ValidationError('Invalid name');
      }
      if (typeof subdomain !== 'string' || !SUBDOMAIN_RE.test(subdomain)) throw new ValidationError('Invalid subdomain');
      if (typeof templateId !== 'string') throw new ValidationError('Invalid templateId');
      if (failAt !== undefined && !STEP_NAMES.includes(failAt as StepName)) throw new ValidationError('Invalid failAt');
      if (!(await data.stores.listTemplates()).some((t) => t.id === templateId)) {
        throw new NotFoundError(`Template ${templateId} not found`);
      }
      if (await data.domains.resolve(`${subdomain}.localhost`)) throw new ConflictError(`Subdomain ${subdomain} is taken`);

      reload();
      const id = crypto.randomUUID();
      const rec: JobRecord = {
        job: { id, tenantId, status: 'pending', steps: STEP_NAMES.map((n) => ({ name: n, status: 'pending' })) },
        input: { name, subdomain, templateId },
        failAt: failAt as StepName | undefined,
        failAtConsumed: false,
      };
      records[id] = rec;
      save();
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
        return execute(rec);
      });
    },

    async rollback(tenantId, jobId) {
      reload();
      find(tenantId, jobId);
      return serialized(jobId, async () => {
        reload();
        const rec = find(tenantId, jobId);
        const { job } = rec;
        if (job.status === 'rolled_back') return structuredClone(job);
        if (job.status === 'running') throw new ConflictError(`Job ${jobId} is running`);
        if (job.storeId) {
          inFlight.add(jobId);
          try {
            await data.stores.remove(tenantId, job.storeId);
          } catch (e) {
            if (!(e instanceof NotFoundError)) throw e;
          } finally {
            inFlight.delete(jobId);
          }
        }
        job.status = 'rolled_back';
        save();
        return structuredClone(job);
      });
    },
  };
}
