import { requireClaims } from '../../../../lib/auth';
import { getData } from '../../../../lib/data';
import { AgentUnavailableError, getAgentModel, runAgent } from '../../../../lib/agent';
import { BadRequest, DEFAULT_LOCALE, handle, json, readJsonObject, str } from '../../../../lib/http';

const MAX_PROMPT = 4000;

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const body = await readJsonObject(req);
    const storeId = str(body.storeId, 'storeId');
    const slug = str(body.slug, 'slug', 100);
    const prompt = str(body.prompt, 'prompt', MAX_PROMPT);
    if (prompt.trim().length === 0) throw new BadRequest('Invalid prompt');

    const data = getData();
    // Ownership and page existence are checked before any model call is paid for.
    await data.stores.get(claims.tenantId, storeId);
    await data.pages.getDraft(claims.tenantId, storeId, slug, DEFAULT_LOCALE);

    let result;
    try {
      result = await runAgent(getAgentModel(), prompt);
    } catch (e) {
      if (e instanceof AgentUnavailableError) return json({ error: e.message }, 503);
      throw e;
    }
    if (!result.ok) return json({ result }, 422);
    const rev = await data.pages.saveDraft(claims.tenantId, storeId, slug, DEFAULT_LOCALE, result.data, 'agent_generated', claims.sub);
    return json({ result, revisionId: rev.id });
  });
}
