import { requireClaims } from '../../../../lib/auth';
import { getData, getJobs } from '../../../../lib/data';
import { AgentAbortedError, AgentUnavailableError, getAgentModel, runSitePlan, startSiteRun } from '../../../../lib/agent';
import { BadRequest, handle, json, readJsonObject, str } from '../../../../lib/http';
import { revalidateJobStore } from '../../../../lib/jobs-http';

const MAX_PROMPT = 4000;

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const body = await readJsonObject(req);
    const prompt = str(body.prompt, 'prompt', MAX_PROMPT);
    if (prompt.trim().length === 0) throw new BadRequest('Invalid prompt');

    const data = getData();
    const model = getAgentModel();
    const templates = (await data.stores.listTemplates()).map((t) => ({ id: t.id, name: t.name, serveType: t.serveType }));
    let planned;
    try {
      // A client that goes away before the plan is ready aborts it: the CLI child is killed and no run starts.
      planned = await runSitePlan(
        model,
        prompt,
        { templates, isSubdomainTaken: async (s) => (await data.domains.resolve(`${s}.localhost`)) !== null },
        { signal: req.signal },
      );
    } catch (e) {
      if (e instanceof AgentUnavailableError) return json({ error: e.message }, 503);
      if (e instanceof AgentAbortedError) return json({ error: 'Client closed request' }, 499);
      throw e;
    }
    if (!planned.ok) {
      return json({ error: planned.subdomainTaken ? 'Subdomain is taken' : 'Invalid site plan', issues: planned.issues }, planned.subdomainTaken ? 409 : 422);
    }

    const run = startSiteRun(
      {
        data,
        jobs: getJobs(),
        model,
        tenantId: claims.tenantId,
        actor: claims.sub,
        onJob: revalidateJobStore,
      },
      planned.plan,
    );
    return json({ runId: run.id, plan: run.plan }, 202);
  });
}
