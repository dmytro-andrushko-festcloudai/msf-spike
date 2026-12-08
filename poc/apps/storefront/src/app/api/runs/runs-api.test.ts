import { beforeEach, describe, expect, it } from 'vitest';
import { signToken } from '../../../lib/auth';
import { GET as listRuns } from './route';

type Listed = {
  id: string;
  kind: string;
  storeId: string;
  jobId: string | null;
  startedAt: string;
  version: string | null;
  fromVersion: string | null;
};

async function call(token: string | null) {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await listRuns(new Request('http://x/api/runs', { headers }));
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
});

describe('GET /api/runs', () => {
  it("returns every run of the tenant's stores, newest first, each with its store", async () => {
    const r = await call(await signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }));
    expect(r.status).toBe(200);
    const runs = r.body.runs as Listed[];
    expect(new Set(runs.map((x) => x.storeId))).toEqual(new Set(['site-b4', 'store-b1', 'store-b2', 'store-b3']));
    const times = runs.map((x) => x.startedAt);
    expect(times).toEqual([...times].sort().reverse());
    expect(runs.find((x) => x.storeId === 'store-b2' && x.kind === 'rollback')).toMatchObject({
      fromVersion: '0.0.2',
      version: '0.0.1',
    });
    expect(runs.find((x) => x.storeId === 'store-b3' && x.kind === 'provision')).toMatchObject({
      jobId: 'seed-job-store-b3',
    });
    expect(runs.find((x) => x.kind === 'publish')).toMatchObject({ jobId: null });
  });

  it('is 401 without a token', async () => {
    expect((await call(null)).status).toBe(401);
  });
});
