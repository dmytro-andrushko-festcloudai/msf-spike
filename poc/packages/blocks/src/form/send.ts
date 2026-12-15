export type SendResult =
  | { kind: 'sent'; message: string; redirectTo?: string }
  | { kind: 'invalid'; issues: { path: string; message: string }[] }
  | { kind: 'failed'; message?: string };

export const TRAP_FIELD = '_gotcha';
export const LOCALE_FIELD = '_locale';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Posts what the visitor filled in as the site's own route expects it; never throws. */
export async function sendForm(formId: string, entries: Iterable<[string, unknown]>, doFetch: Fetch = fetch): Promise<SendResult> {
  const values: Record<string, string> = {};
  let trap = '';
  let locale: string | undefined;
  for (const [name, value] of entries) {
    if (typeof value !== 'string') continue;
    if (name === TRAP_FIELD) trap = value;
    else if (name === LOCALE_FIELD) locale = value;
    else values[name] = value;
  }
  try {
    const res = await doFetch(`/api/forms/${encodeURIComponent(formId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ values, [TRAP_FIELD]: trap, ...(locale ? { locale } : {}) }),
    });
    const body = (await res.json()) as { ok?: boolean; message?: string; redirectTo?: string; error?: string; issues?: { path: string; message: string }[] };
    if (res.ok && body.ok) return { kind: 'sent', message: body.message ?? '', ...(body.redirectTo ? { redirectTo: body.redirectTo } : {}) };
    if (res.status === 400 && Array.isArray(body.issues) && body.issues.length > 0) return { kind: 'invalid', issues: body.issues };
    return { kind: 'failed', ...(res.status === 429 && body.error ? { message: body.error } : {}) };
  } catch {
    return { kind: 'failed' };
  }
}
