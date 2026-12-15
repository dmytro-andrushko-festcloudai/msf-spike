import { requireClaims } from '../../../../lib/auth';
import { getData } from '../../../../lib/data';
import { AgentAbortedError, AgentUnavailableError, getAgentModel, runAgent } from '../../../../lib/agent';
import { BadRequest, LOCALE_RE, handle, json, readJsonObject, siteDefaultLocale, str } from '../../../../lib/http';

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
    const locale = body.locale === undefined ? await siteDefaultLocale(claims.tenantId, storeId) : str(body.locale, 'locale', 10);
    if (!LOCALE_RE.test(locale)) throw new BadRequest('Invalid locale');
    const current = await data.pages.getDraft(claims.tenantId, storeId, slug, locale);
    const { title, description } = current.data.root.props;
    const context = [
      title ? `Current page title: ${JSON.stringify(title)}` : '',
      description ? `Current page description: ${JSON.stringify(description)}` : '',
    ].filter(Boolean);

    let result;
    try {
      // A client that goes away aborts the run: the CLI child is killed and no draft is saved.
      result = await runAgent(getAgentModel(), context.length > 0 ? `${prompt}\n\n${context.join('\n')}` : prompt, { signal: req.signal });
    } catch (e) {
      if (e instanceof AgentUnavailableError) return json({ error: e.message }, 503);
      if (e instanceof AgentAbortedError) return json({ error: 'Client closed request' }, 499);
      throw e;
    }
    if (!result.ok) return json({ result }, 422);
    // The model may drop the root texts of an existing page; an explicit value from the model is kept.
    // A blank value from the model counts as omitted. A different non-empty one is kept: only the prompt tells the model not to change the text.
    const given = result.data.root.props;
    result.data.root = {
      props: {
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(given.title?.trim() ? { title: given.title } : {}),
        ...(given.description?.trim() ? { description: given.description } : {}),
      },
    };
    const rev = await data.pages.saveDraft(claims.tenantId, storeId, slug, locale, result.data, 'agent_generated', claims.sub);
    return json({ result, revisionId: rev.id });
  });
}
