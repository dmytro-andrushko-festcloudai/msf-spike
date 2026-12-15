import { NotFoundError } from '@msf/data';
import { getData } from '../../../../lib/data';
import { postForm } from '../../../../lib/form-post';
import { BadRequest, handle } from '../../../../lib/http';
import { normalizeHost } from '../../../../lib/host';
import { createRateLimiter } from '../../../../lib/rate-limit';
import { resolveSite } from '../../../../lib/site';

const g = globalThis as { __pocFormLimits?: { byIp: ReturnType<typeof createRateLimiter>; byForm: ReturnType<typeof createRateLimiter> } };
const limits = () => (g.__pocFormLimits ??= { byIp: createRateLimiter(5, 10 * 60_000), byForm: createRateLimiter(200, 24 * 3_600_000) });

// Public and same-origin: the site is the Host the storefront answers on, and the request carries no token.
export function POST(req: Request, ctx: { params: Promise<{ formId: string }> }): Promise<Response> {
  return handle(async () => {
    const host = normalizeHost(req.headers.get('host'));
    if (!host) throw new BadRequest('Invalid host');
    const site = await resolveSite(host);
    if (!site) throw new NotFoundError(`No site for ${host}`);
    const { formId } = await ctx.params;
    return postForm(req, formId, { data: getData(), site, ...limits() });
  });
}
