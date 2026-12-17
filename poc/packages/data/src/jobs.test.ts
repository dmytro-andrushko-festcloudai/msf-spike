import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  createJobs,
  createMockData,
  seedJobs,
} from './index';
import type { StepName } from './index';

const input = { name: 'New shop', subdomain: 'new-shop', templateId: 'tpl-fashion' };
const setup = () => {
  const data = createMockData();
  return { data, jobs: createJobs(data) };
};
const storeCount = async (data: ReturnType<typeof createMockData>) => (await data.stores.list('tenant-a')).length;

describe('provisioning jobs', () => {
  it('creates the state directory when it does not exist', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'missing', 'state.json');
    const data = createMockData({ statePath });
    await createJobs(data, { statePath }).start('tenant-a', input);
    expect(existsSync(`${statePath}.jobs.json`)).toBe(true);
  });

  it('a successful job ends done with all three steps done and a resolvable host', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', input);
    expect(job.status).toBe('done');
    expect(job.steps.map((s) => [s.name, s.status])).toEqual([
      ['create_store', 'done'],
      ['clone_pages', 'done'],
      ['assign_subdomain', 'done'],
    ]);
    expect(await data.domains.resolve('new-shop.localhost')).toEqual({ storeId: job.storeId, tenantId: 'tenant-a' });
    expect(await data.pages.getPublished(job.storeId!, 'home', 'uk')).toBeNull();
    expect(await jobs.get('tenant-a', job.id)).toEqual(job);
    expect((await jobs.list('tenant-a')).map((j) => j.id)).toEqual([job.id]);
    expect(await jobs.list('tenant-b')).toEqual([]);
  });

  it('a successful job leaves one done provision run that holds the first version', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', input);
    const runs = await data.runs.list('tenant-a', job.storeId!);
    expect(runs).toHaveLength(1);
    const [run] = runs;
    expect(run).toMatchObject({ kind: 'provision', status: 'done', attempt: 1, jobId: job.id, storeId: job.storeId });
    expect(run!.finishedAt).toBe(job.finishedAt);
    expect(run!.steps).toEqual(job.steps);
    expect(run!.steps.every((s) => s.status === 'done' && s.startedAt && s.finishedAt)).toBe(true);
    expect(await data.publish.list('tenant-a', job.storeId!)).toHaveLength(0);
    expect(run!.versionId).toBeUndefined();
    expect(job.versionId).toBeUndefined();
  });

  it('leaves a new site a draft: nothing is published until its owner publishes', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', input);
    const site = await data.stores.get('tenant-a', job.storeId!);
    expect(await data.pages.getPublished(site.id, '', site.locales[0]!)).toBeNull();
    expect(await data.pages.getLiveSettings(site.id)).toBeNull();
    expect(await data.pages.getDraft('tenant-a', site.id, 'home', site.locales[0]!)).toBeTruthy();
    expect((await data.stores.summaries('tenant-a'))[site.id]).toMatchObject({ status: 'draft', publishedVersion: null });
  });

  it('turning the shop on in a never published site adds its pages as a draft only', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', { ...input, templateId: 'tpl-business' });
    const site = await data.stores.get('tenant-a', job.storeId!);
    await data.stores.update('tenant-a', site.id, { shopEnabled: true }, 'user-a');
    expect(await data.publish.list('tenant-a', site.id)).toHaveLength(0);
    expect(await data.pages.getPublished(site.id, 'products', site.locales[0]!)).toBeNull();
  });

  it('a job saved before the change drops its unfinished publish step and finishes as a draft', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'state.json');
    const data = createMockData({ statePath });
    const failed = await createJobs(data, { statePath }).start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    const file = `${statePath}.jobs.json`;
    const records = JSON.parse(readFileSync(file, 'utf8'));
    records[failed.id].job.steps.push({ name: 'publish', status: 'pending' });
    writeFileSync(file, JSON.stringify(records));
    const done = await createJobs(data, { statePath }).retry('tenant-a', failed.id);
    expect(done.status).toBe('done');
    expect(done.steps.map((s) => s.name)).toEqual(['create_store', 'clone_pages', 'assign_subdomain']);
    expect(await data.publish.list('tenant-a', done.storeId!)).toHaveLength(0);
  });

  it('a retried job leaves a failed and a done attempt, the second keeping earlier step times', async () => {
    const { data, jobs } = setup();
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    const done = await jobs.retry('tenant-a', failed.id);
    const [second, first] = await data.runs.list('tenant-a', done.storeId!);
    expect(first).toMatchObject({ kind: 'provision', status: 'failed', attempt: 1, jobId: failed.id });
    expect(first!.steps).toEqual(failed.steps);
    expect(first!.steps[2]!.error).toMatch(/assign_subdomain/);
    expect(first!.finishedAt).toBe(failed.finishedAt);
    expect(second).toMatchObject({ kind: 'provision', status: 'done', attempt: 2, jobId: failed.id });
    expect(second!.steps).toEqual(done.steps);
    expect(second!.steps.slice(0, 2)).toEqual(failed.steps.slice(0, 2));
    expect(second!.steps[2]!.error).toBeUndefined();
    expect(second!.versionId).toBeUndefined();
  });

  it('retrying a seeded failed job adds attempt 2 after the seeded run', async () => {
    const data = createMockData();
    const job = await createJobs(data, { seed: seedJobs() }).retry('tenant-b', 'seed-job-store-b3');
    const runs = await data.runs.list('tenant-b', 'store-b3');
    expect(runs.map((r) => [r.id === 'seed-run-store-b3-1', r.attempt, r.status])).toEqual([
      [false, 2, 'done'],
      [true, 1, 'failed'],
    ]);
    expect(runs[0]!.versionId).toBeUndefined();
    expect(job.versionId).toBeUndefined();
  });

  it('creates the store on the tier it was asked for, shared by default', async () => {
    const { data, jobs } = setup();
    const dedicated = await jobs.start('tenant-a', { ...input, tier: 'dedicated' });
    expect((await data.stores.get('tenant-a', dedicated.storeId!)).tier).toBe('dedicated');
    const shared = await jobs.start('tenant-a', { ...input, subdomain: 'shared-shop' });
    expect((await data.stores.get('tenant-a', shared.storeId!)).tier).toBe('shared');
  });

  it('rejects an unknown tier and starts no job', async () => {
    const { data, jobs } = setup();
    const before = await storeCount(data);
    await expect(jobs.start('tenant-a', { ...input, tier: 'gold' as never })).rejects.toThrow(
      new ValidationError('Invalid tier'),
    );
    expect(await jobs.list('tenant-a')).toEqual([]);
    expect(await storeCount(data)).toBe(before);
  });

  it('keeps the tier when a store removed out of band is provisioned again', async () => {
    const { data, jobs } = setup();
    const failed = await jobs.start('tenant-a', { ...input, tier: 'dedicated', failAt: 'assign_subdomain' });
    await data.stores.remove('tenant-a', failed.storeId!);
    const done = await jobs.retry('tenant-a', failed.id);
    expect((await data.stores.get('tenant-a', done.storeId!)).tier).toBe('dedicated');
  });

  it('jobs from an old file without a tier provision a shared store', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'state.json');
    const data = createMockData({ statePath });
    const failed = await createJobs(data, { statePath }).start('tenant-a', { ...input, failAt: 'create_store' });
    const file = `${statePath}.jobs.json`;
    const records = JSON.parse(readFileSync(file, 'utf8'));
    for (const rec of Object.values<{ input: Record<string, unknown> }>(records)) delete rec.input.tier;
    writeFileSync(file, JSON.stringify(records));
    const done = await createJobs(data, { statePath }).retry('tenant-a', failed.id);
    expect((await data.stores.get('tenant-a', done.storeId!)).tier).toBe('shared');
  });

  it('jobs from an old file without a run still retry and roll back, adding no provision run', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'state.json');
    const data = createMockData({ statePath });
    const failed = await createJobs(data, { statePath }).start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    const file = `${statePath}.jobs.json`;
    const records = JSON.parse(readFileSync(file, 'utf8'));
    for (const rec of Object.values<Record<string, unknown>>(records)) delete rec.runId;
    writeFileSync(file, JSON.stringify(records));
    const provisions = async () =>
      (await data.runs.list('tenant-a', failed.storeId!)).filter((r) => r.kind === 'provision');
    const before = await provisions();

    const jobs = createJobs(data, { statePath });
    expect((await jobs.retry('tenant-a', failed.id)).status).toBe('done');
    expect(await provisions()).toEqual(before);
    expect((await jobs.rollback('tenant-a', failed.id)).status).toBe('rolled_back');
  });

  it('a job whose store was removed out of band still retries and rolls back', async () => {
    const { data, jobs } = setup();
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    await data.stores.remove('tenant-a', failed.storeId!);
    const done = await jobs.retry('tenant-a', failed.id);
    expect(done.status).toBe('done');
    expect(done.storeId).not.toBe(failed.storeId);
    expect(await data.runs.list('tenant-a', done.storeId!)).toMatchObject([
      { kind: 'provision', attempt: 2, status: 'done' },
    ]);

    const other = await jobs.start('tenant-a', { ...input, subdomain: 'other-shop', failAt: 'assign_subdomain' });
    await data.stores.remove('tenant-a', other.storeId!);
    expect((await jobs.rollback('tenant-a', other.id)).status).toBe('rolled_back');
  });

  it.each(Array.from({ length: 8 }, (_, i) => i + 1))(
    'a journal update failing at call %i neither leaves the job running nor fails a done step',
    async (failing) => {
      const data = createMockData();
      const update = data.runs.update.bind(data.runs);
      let calls = 0;
      data.runs.update = async (...a) => {
        if (++calls === failing) throw new Error('journal down');
        return update(...a);
      };
      const job = await createJobs(data).start('tenant-a', input);
      expect(job.status).toBe('done');
      expect(job.steps.every((s) => s.status === 'done')).toBe(true);
      expect(await data.publish.list('tenant-a', job.storeId!)).toHaveLength(0);
      const [run] = await data.runs.list('tenant-a', job.storeId!);
      // The eighth call is the last one, so only an earlier failure is caught up by a later update.
      if (failing < 8) expect(run).toMatchObject({ status: 'done', steps: job.steps });
    },
  );

  it.each([
    ['warns about', new Error('journal down'), true],
    ['stays silent on', new NotFoundError('run gone'), false],
  ])('the journal %s a failed run update', async (_, error, warns) => {
    const data = createMockData();
    data.runs.update = async () => {
      throw error;
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect((await createJobs(data).start('tenant-a', input)).status).toBe('done');
      if (warns) expect(warn).toHaveBeenCalledWith(expect.any(String), error);
      else expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('retrying a job left running by a crash closes its previous run as failed', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'state.json');
    const data = createMockData({ statePath });
    const failed = await createJobs(data, { statePath }).start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    const file = `${statePath}.jobs.json`;
    const records = JSON.parse(readFileSync(file, 'utf8'));
    const rec = records[failed.id];
    rec.job.status = 'running';
    delete rec.job.finishedAt;
    writeFileSync(file, JSON.stringify(records));
    await data.runs.update('tenant-a', rec.runId, { status: 'running', finishedAt: undefined });

    const done = await createJobs(data, { statePath }).retry('tenant-a', failed.id);
    const [second, first] = await data.runs.list('tenant-a', done.storeId!);
    expect(second).toMatchObject({ attempt: 2, status: 'done' });
    expect(first).toMatchObject({ attempt: 1, status: 'failed' });
    expect(first!.finishedAt).toBeTruthy();
  });

  it('rollback marks the run rolled_back before the store and its runs go away', async () => {
    const { data, jobs } = setup();
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    const remove = data.stores.remove.bind(data.stores);
    let seen: string | undefined;
    data.stores.remove = async (tenantId, storeId) => {
      seen = (await data.runs.list(tenantId, storeId))[0]!.status;
      return remove(tenantId, storeId);
    };
    await jobs.rollback('tenant-a', failed.id);
    expect(seen).toBe('rolled_back');
  });

  it('failAt clone_pages leaves status failed, steps before it done, error recorded', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', { ...input, failAt: 'clone_pages' });
    expect(job.status).toBe('failed');
    expect(job.steps.map((s) => s.status)).toEqual(['done', 'failed', 'pending']);
    expect(job.steps[1]!.error).toMatch(/clone_pages/);
    expect(job.steps[1]!.error).not.toMatch(/\n\s+at /);
    expect(await data.domains.resolve('new-shop.localhost')).toBeNull();
  });

  it('retry after failure ends done without creating a second store', async () => {
    const { data, jobs } = setup();
    const before = await storeCount(data);
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'clone_pages' });
    const job = await jobs.retry('tenant-a', failed.id);
    expect(job.status).toBe('done');
    expect(job.storeId).toBe(failed.storeId);
    expect(job.steps.every((s) => s.status === 'done' && !s.error)).toBe(true);
    expect(await storeCount(data)).toBe(before + 1);
    expect(await data.domains.resolve('new-shop.localhost')).not.toBeNull();
  });

  it.each<StepName>(['create_store', 'clone_pages', 'assign_subdomain'])('failAt %s fails once, then retry passes', async (failAt) => {
    const { jobs } = setup();
    const failed = await jobs.start('tenant-a', { ...input, failAt });
    expect(failed.status).toBe('failed');
    expect((await jobs.retry('tenant-a', failed.id)).status).toBe('done');
  });

  it('retrying a done job is a no-op and does not publish again', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', input);
    const versions = (await data.publish.list('tenant-a', job.storeId!)).length;
    expect(await jobs.retry('tenant-a', job.id)).toEqual(job);
    expect((await data.publish.list('tenant-a', job.storeId!)).length).toBe(versions);
  });

  it('concurrent retries run each step once', async () => {
    const { data, jobs } = setup();
    const before = await storeCount(data);
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'create_store' });
    const results = await Promise.all([jobs.retry('tenant-a', failed.id), jobs.retry('tenant-a', failed.id)]);
    expect(results.map((j) => j.status)).toEqual(['done', 'done']);
    expect(await storeCount(data)).toBe(before + 1);
    expect(await data.publish.list('tenant-a', results[0]!.storeId!)).toHaveLength(0);
  });

  it('rollback removes the store, the host stops resolving and the subdomain can be reused', async () => {
    const { data, jobs } = setup();
    const before = await storeCount(data);
    const job = await jobs.start('tenant-a', input);
    const rolled = await jobs.rollback('tenant-a', job.id);
    expect(rolled.status).toBe('rolled_back');
    expect(await data.domains.resolve('new-shop.localhost')).toBeNull();
    expect(await storeCount(data)).toBe(before);
    expect(await jobs.rollback('tenant-a', job.id)).toEqual(rolled);
    await expect(jobs.retry('tenant-a', job.id)).rejects.toBeInstanceOf(ConflictError);

    const again = await jobs.start('tenant-a', input);
    expect(again.status).toBe('done');
    expect(await data.domains.resolve('new-shop.localhost')).toEqual({ storeId: again.storeId, tenantId: 'tenant-a' });
  });

  it('rolls back a failed job that created a store', async () => {
    const { data, jobs } = setup();
    const before = await storeCount(data);
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    expect((await jobs.rollback('tenant-a', failed.id)).status).toBe('rolled_back');
    expect(await storeCount(data)).toBe(before);
  });

  it("another tenant's job returns ForbiddenError", async () => {
    const { jobs } = setup();
    const job = await jobs.start('tenant-a', input);
    for (const op of [jobs.get, jobs.retry, jobs.rollback]) {
      await expect(op('tenant-b', job.id)).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it('unknown and inherited-key job ids are NotFound', async () => {
    const { jobs } = setup();
    for (const id of ['nope', '__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      await expect(jobs.get('tenant-a', id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(jobs.retry('tenant-a', id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(jobs.rollback('tenant-a', id)).rejects.toBeInstanceOf(NotFoundError);
    }
  });

  it('a taken subdomain is a ConflictError and creates no store or job', async () => {
    const { data, jobs } = setup();
    const before = await storeCount(data);
    await expect(jobs.start('tenant-a', { ...input, subdomain: 'store-b1' })).rejects.toBeInstanceOf(ConflictError);
    await jobs.start('tenant-a', input);
    const count = await storeCount(data);
    await expect(jobs.start('tenant-b', input)).rejects.toBeInstanceOf(ConflictError);
    expect(await storeCount(data)).toBe(count);
    expect(count).toBe(before + 1);
    expect(await jobs.list('tenant-b')).toEqual([]);
  });

  it('rejects invalid input', async () => {
    const { jobs } = setup();
    const bad: [unknown, unknown][] = [
      [{ ...input, name: '' }, ValidationError],
      [{ ...input, name: '   ' }, ValidationError],
      [{ ...input, name: 'x'.repeat(81) }, ValidationError],
      [{ ...input, name: 5 }, ValidationError],
      [{ ...input, subdomain: 'Bad_Sub' }, ValidationError],
      [{ ...input, subdomain: '' }, ValidationError],
      [{ ...input, subdomain: 7 }, ValidationError],
      [{ ...input, templateId: 7 }, ValidationError],
      [{ ...input, templateId: 'nope' }, NotFoundError],
      [{ ...input, templateId: 'store-a' }, NotFoundError],
      [{ ...input, templateId: '__proto__' }, NotFoundError],
      [{ ...input, failAt: 'explode' }, ValidationError],
    ];
    for (const [i, err] of bad) {
      await expect(jobs.start('tenant-a', i as never), JSON.stringify(i)).rejects.toBeInstanceOf(err as never);
    }
    expect(await jobs.list('tenant-a')).toEqual([]);
  });

  it('persists jobs across instances sharing the state files', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'state.json');
    const one = createJobs(createMockData({ statePath }), { statePath });
    const two = createJobs(createMockData({ statePath }), { statePath });
    expect(await two.list('tenant-a')).toEqual([]);
    expect(existsSync(`${statePath}.jobs.json`)).toBe(false);
    const failed = await one.start('tenant-a', { ...input, failAt: 'assign_subdomain' });
    expect(existsSync(`${statePath}.jobs.json`)).toBe(true);
    expect(await two.get('tenant-a', failed.id)).toEqual(failed);
    const done = await two.retry('tenant-a', failed.id);
    expect(done.status).toBe('done');
    expect(await one.get('tenant-a', failed.id)).toEqual(done);
  });

  describe('in-flight jobs survive reloads', () => {
    const slowSetup = () => {
      const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'state.json');
      const data = createMockData({ statePath });
      let release!: () => void;
      let reached!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const atStep = new Promise<void>((r) => (reached = r));
      const clone = data.stores.cloneTemplate;
      let slow = true;
      data.stores.cloneTemplate = async (...a) => {
        if (slow) {
          reached();
          await gate;
        }
        return clone(...a);
      };
      return { statePath, data, jobs: createJobs(data, { statePath }), release, atStep, fast: () => (slow = false) };
    };

    it('keeps progress of a slow job while get, list and another start reload the file', async () => {
      const { statePath, data, jobs, release, atStep } = slowSetup();
      const running = jobs.start('tenant-a', input);
      await atStep;
      const id = (await jobs.list('tenant-a'))[0]!.id;
      await jobs.get('tenant-a', id);
      await jobs.start('tenant-a', { ...input, subdomain: 'second-shop', failAt: 'create_store' });
      await jobs.list('tenant-a');
      release();
      const job = await running;
      expect(job.status).toBe('done');

      const fresh = createJobs(data, { statePath });
      const persisted = await fresh.get('tenant-a', id);
      expect(persisted).toEqual(job);
      expect(persisted.storeId).toBeTruthy();
      expect(persisted.steps.every((s) => s.status === 'done')).toBe(true);
    });

    it('retry after an interleaved failure does not create a second store', async () => {
      const { statePath, data, jobs, release, atStep, fast } = slowSetup();
      const failing = jobs.start('tenant-a', { ...input, failAt: 'assign_subdomain' });
      await atStep;
      const id = (await jobs.list('tenant-a'))[0]!.id;
      await jobs.get('tenant-a', id);
      await jobs.start('tenant-a', { ...input, subdomain: 'second-shop', failAt: 'create_store' });
      release();
      fast();
      const failed = await failing;
      expect(failed.status).toBe('failed');
      const before = await storeCount(data);

      const fresh = createJobs(data, { statePath });
      expect(await fresh.get('tenant-a', id)).toEqual(failed);
      expect((await fresh.retry('tenant-a', id)).status).toBe('done');
      expect(await storeCount(data)).toBe(before);
    });
  });
  it('a get() during the store removal does not lose the rolled_back status', async () => {
    const data = createMockData();
    const jobs = createJobs(data, { statePath: join(mkdtempSync(join(tmpdir(), 'jobs-')), 'state') });
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'clone_pages' });
    const remove = data.stores.remove.bind(data.stores);
    let reading: Promise<unknown> = Promise.resolve();
    data.stores.remove = async (tenantId, storeId) => {
      reading = jobs.get('tenant-a', failed.id);
      await reading;
      return remove(tenantId, storeId);
    };
    await jobs.rollback('tenant-a', failed.id);
    await reading;
    expect((await jobs.get('tenant-a', failed.id)).status).toBe('rolled_back');
  });
});

describe('migration jobs', () => {
  const runsOf = (data: ReturnType<typeof createMockData>) => data.runs.list('tenant-a', 'store-a');

  it('moves the store between tiers through three steps mirrored into a migrate run', async () => {
    const { data, jobs } = setup();
    const job = await jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated', createdBy: 'user-a' });
    expect(job).toMatchObject({ kind: 'migrate', status: 'done', storeId: 'store-a', createdBy: 'user-a' });
    expect(job.steps.map((s) => [s.name, s.status])).toEqual([
      ['prepare_pool', 'done'],
      ['switch_routing', 'done'],
      ['release_pool', 'done'],
    ]);
    expect(await data.stores.get('tenant-a', 'store-a')).toMatchObject({ tier: 'dedicated', updatedBy: 'user-a' });
    const [run] = await runsOf(data);
    expect(run).toMatchObject({ kind: 'migrate', status: 'done', attempt: 1, jobId: job.id, tier: { from: 'shared', to: 'dedicated' } });
    expect(run!.steps).toEqual(job.steps);
  });

  it('marks provision jobs with their kind, including seeded ones', async () => {
    const data = createMockData();
    const jobs = createJobs(data, { seed: seedJobs() });
    await jobs.start('tenant-a', input);
    expect((await jobs.list('tenant-a')).every((j) => j.kind === 'provision')).toBe(true);
  });

  it('jobs from an old file without a kind load as provision jobs', async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-jobs-')), 'state.json');
    const data = createMockData({ statePath });
    const job = await createJobs(data, { statePath }).start('tenant-a', input);
    const file = `${statePath}.jobs.json`;
    const records = JSON.parse(readFileSync(file, 'utf8'));
    for (const rec of Object.values<{ job: Record<string, unknown> }>(records)) delete rec.job.kind;
    writeFileSync(file, JSON.stringify(records));
    expect((await createJobs(data, { statePath }).get('tenant-a', job.id)).kind).toBe('provision');
  });

  it('rejects before any write: same tier, unknown tier or failAt, template, foreign or unknown store', async () => {
    const { data, jobs } = setup();
    const before = await runsOf(data);
    await expect(jobs.migrate('tenant-a', 'store-a', { tier: 'shared' })).rejects.toThrow(
      new ValidationError('Store is already on shared'),
    );
    await expect(jobs.migrate('tenant-a', 'store-a', { tier: 'gold' as never })).rejects.toBeInstanceOf(ValidationError);
    await expect(
      jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated', failAt: 'publish' as never }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(jobs.migrate('platform', 'tpl-fashion', { tier: 'dedicated' })).rejects.toBeInstanceOf(ValidationError);
    await expect(jobs.migrate('tenant-b', 'store-a', { tier: 'dedicated' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(jobs.migrate('tenant-a', 'nope', { tier: 'dedicated' })).rejects.toBeInstanceOf(NotFoundError);
    expect(await runsOf(data)).toEqual(before);
    expect(await jobs.list('tenant-a')).toEqual([]);
  });

  it('a second migration of the store is a conflict while the first one runs', async () => {
    const { data, jobs } = setup();
    const setTier = data.stores.setTier.bind(data.stores);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    data.stores.setTier = async (...a) => {
      await gate;
      return setTier(...a);
    };
    const running = jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated' });
    const second = jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated' });
    await expect(second).rejects.toBeInstanceOf(ConflictError);
    expect((await data.stores.summaries('tenant-a'))['store-a']).toMatchObject({ migratingTo: 'dedicated' });
    release();
    expect((await running).status).toBe('done');
    expect((await data.stores.summaries('tenant-a'))['store-a']).toMatchObject({ tier: 'dedicated', migratingTo: null });
    expect((await runsOf(data)).filter((r) => r.kind === 'migrate')).toHaveLength(1);
  });

  it('retries a failed migration as a new attempt that keeps the original tiers', async () => {
    const { data, jobs } = setup();
    const failed = await jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated', failAt: 'switch_routing' });
    expect(failed.status).toBe('failed');
    expect((await data.stores.get('tenant-a', 'store-a')).tier).toBe('shared');
    const done = await jobs.retry('tenant-a', failed.id);
    expect(done).toMatchObject({ kind: 'migrate', status: 'done' });
    expect((await data.stores.get('tenant-a', 'store-a')).tier).toBe('dedicated');
    expect((await runsOf(data)).slice(0, 2)).toMatchObject([
      { kind: 'migrate', attempt: 2, status: 'done', tier: { from: 'shared', to: 'dedicated' } },
      { kind: 'migrate', attempt: 1, status: 'failed', tier: { from: 'shared', to: 'dedicated' } },
    ]);
  });

  it('a migration retry whose store was removed out of band is NotFound and provisions nothing', async () => {
    const { data, jobs } = setup();
    const failed = await jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated', failAt: 'prepare_pool' });
    await data.stores.remove('tenant-a', 'store-a');
    const count = await storeCount(data);
    await expect(jobs.retry('tenant-a', failed.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await storeCount(data)).toBe(count);
  });

  it('cannot be rolled back', async () => {
    const { data, jobs } = setup();
    const job = await jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated' });
    await expect(jobs.rollback('tenant-a', job.id)).rejects.toThrow(new ConflictError('Migration jobs cannot be rolled back'));
    expect((await data.stores.get('tenant-a', 'store-a')).tier).toBe('dedicated');
  });
});

describe('subdomain jobs', () => {
  const seeded = () => {
    const data = createMockData();
    return { data, jobs: createJobs(data, { seed: seedJobs() }) };
  };

  it('gives store-b3, whose provisioning failed before its subdomain, an address through two steps', async () => {
    const { data, jobs } = seeded();
    expect((await data.stores.get('tenant-b', 'store-b3')).subdomain).toBe('');
    const job = await jobs.changeSubdomain('tenant-b', 'store-b3', { subdomain: 'b3-home', createdBy: 'user-b' });
    expect(job).toMatchObject({ kind: 'subdomain', status: 'done', storeId: 'store-b3', subdomain: { from: '', to: 'b3-home' } });
    expect(job.steps.map((s) => [s.name, s.status])).toEqual([
      ['assign_subdomain', 'done'],
      ['release_subdomain', 'done'],
    ]);
    expect(await data.domains.resolve('b3-home.localhost')).toEqual({ storeId: 'store-b3', tenantId: 'tenant-b' });
    const [run] = await data.runs.list('tenant-b', 'store-b3');
    expect(run).toMatchObject({ kind: 'subdomain', status: 'done', jobId: job.id, subdomain: { from: '', to: 'b3-home' } });
    expect(run!.steps).toEqual(job.steps);
  });

  it("a retry of store-b3's failed provisioning keeps the subdomain given since", async () => {
    const { data, jobs } = seeded();
    await jobs.changeSubdomain('tenant-b', 'store-b3', { subdomain: 'b3-home' });
    expect((await jobs.retry('tenant-b', 'seed-job-store-b3')).status).toBe('done');
    expect((await data.stores.get('tenant-b', 'store-b3')).subdomain).toBe('b3-home');
    expect(await data.domains.resolve('store-b3.localhost')).toBeNull();
  });

  it('moves store-b1 to a new host and the old one stops resolving', async () => {
    const { data, jobs } = seeded();
    const job = await jobs.changeSubdomain('tenant-b', 'store-b1', { subdomain: 'b1-new' });
    expect(job.subdomain).toEqual({ from: 'store-b1', to: 'b1-new' });
    expect(await data.domains.resolve('store-b1.localhost')).toBeNull();
    expect(await data.domains.resolve('b1-new.localhost')).toEqual({ storeId: 'store-b1', tenantId: 'tenant-b' });
  });

  it('rejects before any write: invalid, taken or same subdomain, unknown failAt, template, foreign or unknown store', async () => {
    const { data, jobs } = seeded();
    const before = await data.runs.list('tenant-b');
    const jobsBefore = await jobs.list('tenant-b');
    await expect(jobs.changeSubdomain('tenant-b', 'store-b1', { subdomain: 'Bad_Name' })).rejects.toThrow(
      new ValidationError('Invalid subdomain'),
    );
    await expect(jobs.changeSubdomain('tenant-b', 'store-b1', { subdomain: 'store-b2' })).rejects.toBeInstanceOf(ConflictError);
    await expect(jobs.changeSubdomain('tenant-b', 'store-b1', { subdomain: 'store-b1' })).rejects.toBeInstanceOf(ConflictError);
    await expect(
      jobs.changeSubdomain('tenant-b', 'store-b1', { subdomain: 'b1-new', failAt: 'publish' as never }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(jobs.changeSubdomain('platform', 'tpl-fashion', { subdomain: 'tpl' })).rejects.toBeInstanceOf(ValidationError);
    await expect(jobs.changeSubdomain('tenant-a', 'store-b1', { subdomain: 'b1-new' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(jobs.changeSubdomain('tenant-b', 'nope', { subdomain: 'b1-new' })).rejects.toBeInstanceOf(NotFoundError);
    expect(await data.runs.list('tenant-b')).toEqual(before);
    expect(await jobs.list('tenant-b')).toEqual(jobsBefore);
  });

  it('is a conflict while a migration of the store runs', async () => {
    const { data, jobs } = setup();
    const setTier = data.stores.setTier.bind(data.stores);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    data.stores.setTier = async (...a) => {
      await gate;
      return setTier(...a);
    };
    const running = jobs.migrate('tenant-a', 'store-a', { tier: 'dedicated' });
    await expect(jobs.changeSubdomain('tenant-a', 'store-a', { subdomain: 'a-new' })).rejects.toBeInstanceOf(ConflictError);
    release();
    expect((await running).status).toBe('done');
    expect((await data.stores.get('tenant-a', 'store-a')).subdomain).toBe('store-a');
  });

  it('failAt release_subdomain leaves the new host, and a retry finishes in a second attempt', async () => {
    const { data, jobs } = setup();
    const failed = await jobs.changeSubdomain('tenant-a', 'store-a', { subdomain: 'a-new', failAt: 'release_subdomain' });
    expect(failed.status).toBe('failed');
    expect(await data.domains.resolve('a-new.localhost')).not.toBeNull();
    expect((await jobs.retry('tenant-a', failed.id)).status).toBe('done');
    expect((await data.runs.list('tenant-a', 'store-a')).slice(0, 2)).toMatchObject([
      { kind: 'subdomain', attempt: 2, status: 'done', subdomain: { from: 'store-a', to: 'a-new' } },
      { kind: 'subdomain', attempt: 1, status: 'failed', subdomain: { from: 'store-a', to: 'a-new' } },
    ]);
  });

  it('cannot be rolled back', async () => {
    const { data, jobs } = setup();
    const job = await jobs.changeSubdomain('tenant-a', 'store-a', { subdomain: 'a-new' });
    await expect(jobs.rollback('tenant-a', job.id)).rejects.toThrow(new ConflictError('Subdomain jobs cannot be rolled back'));
    expect((await data.stores.get('tenant-a', 'store-a')).subdomain).toBe('a-new');
  });
});
