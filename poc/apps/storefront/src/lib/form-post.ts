import { NotFoundError, ValidationError, type DataStore } from '@msf/data';
import { errorResponse, json, LOCALE_RE } from './http';
import type { RateLimiter } from './rate-limit';

export const FORM_MAX_BODY_BYTES = 32 * 1024;
const TRAP = '_gotcha';
const LOCALE_FIELD = '_locale';
const BUSY = 'Too many messages. Please try again later.';

export interface FormPostDeps {
  data: DataStore;
  site: { tenantId: string; storeId: string };
  byIp: RateLimiter;
  byForm: RateLimiter;
}

interface Posted {
  values: unknown;
  trap: boolean;
  locale?: string;
  scripted: boolean;
}

class TooLarge extends Error {}

// The site sends `Referrer-Policy: no-referrer`, and a browser then sends `Origin: null` even from the site's own form, so the
// browser's own word (`Sec-Fetch-Site`) comes first. Another site of the same domain is another tenant: `same-site` is refused too.
function sameOrigin(req: Request): boolean {
  const fetchSite = req.headers.get('sec-fetch-site');
  if (fetchSite !== null) return fetchSite === 'same-origin' || fetchSite === 'none';
  const origin = req.headers.get('origin');
  if (origin === null) return true;
  try {
    return new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}

async function readBody(req: Request): Promise<string> {
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > FORM_MAX_BODY_BYTES) throw new TooLarge();
  const text = await req.text();
  if (new TextEncoder().encode(text).length > FORM_MAX_BODY_BYTES) throw new TooLarge();
  return text;
}

async function parse(req: Request, text: string): Promise<Posted> {
  const type = (req.headers.get('content-type') ?? '').toLowerCase();
  if (type.includes('application/json')) {
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new ValidationError('Fill in the form and send it again');
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new ValidationError('Fill in the form and send it again');
    const { values, locale, [TRAP]: trap } = body as Record<string, unknown>;
    return { values, trap: typeof trap === 'string' && trap !== '', locale: typeof locale === 'string' ? locale : undefined, scripted: true };
  }
  let entries: Iterable<[string, unknown]>;
  try {
    entries = type.includes('multipart/form-data')
      ? (await new Response(text, { headers: { 'content-type': type } }).formData()).entries()
      : new URLSearchParams(text).entries();
  } catch {
    throw new ValidationError('Fill in the form and send it again');
  }
  const values: Record<string, unknown> = Object.create(null);
  let trap = false;
  let locale: string | undefined;
  for (const [key, value] of entries) {
    if (typeof value !== 'string') continue;
    if (key === TRAP) trap = value !== '';
    else if (key === LOCALE_FIELD) locale = value;
    else values[key] = value;
  }
  return { values, trap, locale, scripted: false };
}

const pathOf = (slug: string) => `/${slug}`;

// The anchor is the message the form carries for that outcome; the browser shows it with no script.
function back(path: string, state: 'sent' | 'error', formId: string): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: `${path}#${encodeURIComponent(`${formId}-${state}`)}`, 'Cache-Control': 'no-store' },
  });
}

function ipOf(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function postForm(req: Request, formId: string, deps: FormPostDeps): Promise<Response> {
  const { data, site } = deps;
  const wantsJson = (req.headers.get('content-type') ?? '').includes('application/json') || (req.headers.get('accept') ?? '').includes('application/json');
  try {
    if (!sameOrigin(req)) return json({ error: 'Forbidden' }, 403);
    if (!deps.byIp.hit(ipOf(req))) return busy();

    let text: string;
    try {
      text = await readBody(req);
    } catch (e) {
      if (e instanceof TooLarge) return json({ error: 'The message is too large' }, 413);
      throw e;
    }

    const known = await data.forms.spec(site.storeId, formId);
    if (!known) throw new NotFoundError('Form not found');
    if (!deps.byForm.hit(`${site.storeId}:${formId}`)) return busy();

    const pagePath = pathOf(known.pageSlug);
    let posted: Posted;
    try {
      posted = await parse(req, text);
    } catch (e) {
      if (e instanceof ValidationError && !wantsJson) return back(pagePath, 'error', formId);
      throw e;
    }

    const locale = posted.locale && LOCALE_RE.test(posted.locale) ? posted.locale : undefined;
    let spec;
    try {
      ({ spec } = await data.forms.submit(site.storeId, formId, {
        values: posted.values,
        spam: posted.trap,
        locale,
        metadata: { referrer: req.headers.get('referer') ?? undefined, userAgent: req.headers.get('user-agent') ?? undefined },
      }));
    } catch (e) {
      if (e instanceof ValidationError && !posted.scripted && !wantsJson) return back(pagePath, 'error', formId);
      throw e;
    }

    if (posted.scripted || wantsJson) return json({ ok: true, message: spec.successMessage, ...(spec.redirectTo ? { redirectTo: spec.redirectTo } : {}) });
    if (spec.redirectTo) return new Response(null, { status: 303, headers: { Location: spec.redirectTo, 'Cache-Control': 'no-store' } });
    return back(pathOf(spec.pageSlug), 'sent', formId);
  } catch (e) {
    return errorResponse(e);
  }
}

function busy(): Response {
  const res = json({ error: BUSY }, 429);
  res.headers.set('Retry-After', '600');
  return res;
}
