import { MAX_PAGE_BYTES } from '@msf/block-schema';
import { ConflictError, ForbiddenError, GoneError, NotFoundError, ValidationError } from '@msf/data';
import { AuthError } from './auth';

const ENVELOPE_ALLOWANCE = 1_000;
export const MAX_BODY_BYTES = MAX_PAGE_BYTES + ENVELOPE_ALLOWANCE;
export const LOCALE_RE = /^[a-z]{2}(-[A-Z]{2})?$/;
export const DEFAULT_LOCALE = 'uk';

const NO_STORE = { 'Cache-Control': 'no-store' };

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function noContent(): Response {
  return new Response(null, { status: 204, headers: NO_STORE });
}

export class BadRequest extends Error {}

export function errorResponse(e: unknown): Response {
  if (e instanceof AuthError) return json({ error: 'Unauthorized' }, 401);
  if (e instanceof ForbiddenError) return json({ error: 'Forbidden' }, 403);
  if (e instanceof NotFoundError) return json({ error: 'Not found' }, 404);
  if (e instanceof ValidationError) return json({ error: e.message, issues: e.issues }, 400);
  if (e instanceof ConflictError) return json({ error: e.message }, 409);
  if (e instanceof GoneError) return json({ error: e.message }, 410);
  if (e instanceof BadRequest) return json({ error: e.message }, 400);
  console.error(e);
  return json({ error: 'Internal error' }, 500);
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    return errorResponse(e);
  }
}

export async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new BadRequest('Body too large');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BadRequest('Body must be JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new BadRequest('Body must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

export function localeParam(req: Request): string {
  const v = new URL(req.url).searchParams.get('locale');
  if (v === null) return DEFAULT_LOCALE;
  if (!LOCALE_RE.test(v)) throw new BadRequest('Invalid locale');
  return v;
}

export function str(v: unknown, field: string, max = 200): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > max) throw new BadRequest(`Invalid ${field}`);
  return v;
}
