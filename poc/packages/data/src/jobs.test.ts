import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, createJobs, createMockData } from './index';
import type { StepName } from './index';

const input = { name: 'New shop', subdomain: 'new-shop', templateId: 'tpl-fashion' };
const setup = () => {
  const data = createMockData();
  return { data, jobs: createJobs(data) };
};
const storeCount = async (data: ReturnType<typeof createMockData>) => (await data.stores.list('tenant-a')).length;

describe('provisioning jobs', () => {
  it('a successful job ends done with all four steps done and a resolvable host', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', input);
    expect(job.status).toBe('done');
    expect(job.steps.map((s) => [s.name, s.status])).toEqual([
      ['create_store', 'done'],
      ['clone_pages', 'done'],
      ['assign_subdomain', 'done'],
      ['publish', 'done'],
    ]);
    expect(await data.domains.resolve('new-shop.localhost')).toEqual({ storeId: job.storeId, tenantId: 'tenant-a' });
    expect(await data.pages.getPublished(job.storeId!, 'home', 'uk')).not.toBeNull();
    expect(await jobs.get('tenant-a', job.id)).toEqual(job);
    expect((await jobs.list('tenant-a')).map((j) => j.id)).toEqual([job.id]);
    expect(await jobs.list('tenant-b')).toEqual([]);
  });

  it('failAt clone_pages leaves status failed, steps before it done, error recorded', async () => {
    const { data, jobs } = setup();
    const job = await jobs.start('tenant-a', { ...input, failAt: 'clone_pages' });
    expect(job.status).toBe('failed');
    expect(job.steps.map((s) => s.status)).toEqual(['done', 'failed', 'pending', 'pending']);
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

  it.each<StepName>(['create_store', 'clone_pages', 'assign_subdomain', 'publish'])('failAt %s fails once, then retry passes', async (failAt) => {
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
    expect((await data.publish.list('tenant-a', results[0]!.storeId!)).length).toBe(1);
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
    const failed = await jobs.start('tenant-a', { ...input, failAt: 'publish' });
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
    const failed = await one.start('tenant-a', { ...input, failAt: 'publish' });
    expect(existsSync(`${statePath}.jobs.json`)).toBe(true);
    expect(await two.get('tenant-a', failed.id)).toEqual(failed);
    const done = await two.retry('tenant-a', failed.id);
    expect(done.status).toBe('done');
    expect(await one.get('tenant-a', failed.id)).toEqual(done);
  });
});
