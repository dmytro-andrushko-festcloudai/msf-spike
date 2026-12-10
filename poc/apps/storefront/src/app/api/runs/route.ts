import { toHistory, type RunRecord } from '@msf/data';
import { requireClaims } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { handle, json } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const { tenantId } = await requireClaims(req);
    const data = getData();
    const byStore = new Map<string, RunRecord[]>();
    for (const r of await data.runs.list(tenantId)) {
      if (r.storeId !== undefined) byStore.set(r.storeId, [...(byStore.get(r.storeId) ?? []), r]);
    }
    const perStore = await Promise.all(
      [...byStore].map(async ([storeId, runs]) => {
        const [versions, currentId] = await Promise.all([
          data.publish.list(tenantId, storeId),
          data.publish.current(tenantId, storeId),
        ]);
        return toHistory(runs, versions, currentId).runs.map((run, i) => ({
          ...run,
          storeId,
          jobId: runs[i]!.jobId ?? null,
        }));
      }),
    );
    const runs = perStore.flat().sort((a, b) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0));
    return json({ runs });
  });
}
