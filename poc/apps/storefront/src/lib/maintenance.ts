import { defaultLocaleOf, settingsOrDefault, type DataStore, type Store } from '@msf/data';
import { SUPPORTED_LOCALES } from '@msf/block-schema';
import { getData } from './data';
import { maintenanceTextsOf } from './maintenance-texts';
import { notPublishedTextsOf } from './not-published-texts';

const RETRY_AFTER = '3600';
const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";

type SiteRef = Pick<Store, 'id' | 'name' | 'locales'>;

/** Read from the live version only: a draft that is switched on, or a site never published, is not closed. */
export async function liveMaintenance(store: Pick<Store, 'id'>, data: DataStore = getData()): Promise<{ text: string } | null> {
  const live = await data.pages.getLiveSettings(store.id);
  const maintenance = live && settingsOrDefault(live).maintenance;
  return maintenance?.enabled ? { text: maintenance.text ?? '' } : null;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const plainPage = (input: { siteName: string; locale: string; title: string; text: string; status: number; headers: Record<string, string> }): Response => {
  const lang = (SUPPORTED_LOCALES as readonly string[]).includes(input.locale) ? input.locale : 'en';
  const name = input.siteName.trim();
  const html =
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">` +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${escapeHtml(name === '' ? input.title : `${name} - ${input.title}`)}</title>` +
    '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#fafafa;color:#1f2937}' +
    'main{max-width:32rem;padding:2rem;text-align:center}h1{font-size:1.75rem;margin:0 0 1rem}p{font-size:1.125rem;line-height:1.6;margin:0;white-space:pre-line}</style>' +
    `</head><body><main><h1>${escapeHtml(input.title)}</h1><p>${escapeHtml(input.text)}</p></main></body></html>`;
  return new Response(html, {
    status: input.status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': PAGE_CSP, ...input.headers },
  });
};

/** A page of its own: no script, no outside file, nothing of the site beyond its name and the owner's message. */
export function maintenanceResponse(input: { siteName: string; locale: string; text: string }): Response {
  const lang = (SUPPORTED_LOCALES as readonly string[]).includes(input.locale) ? input.locale : 'en';
  const texts = maintenanceTextsOf(lang);
  const text = input.text.trim() === '' ? texts.defaultText : input.text;
  return plainPage({ siteName: input.siteName, locale: lang, title: texts.title, text, status: 503, headers: { 'Retry-After': RETRY_AFTER } });
}

/** True when the site has no live version: it was created but its owner never published it. */
export async function neverPublished(store: Pick<Store, 'id'>, data: DataStore = getData()): Promise<boolean> {
  return (await data.pages.getLiveSettings(store.id)) === null;
}

/** The answer of a public POST route (a form, an order) on a site with no live version: a plain 404; null when the site is live. */
export async function refuseWhileUnpublished(store: Pick<Store, 'id'>, data: DataStore = getData()): Promise<Response | null> {
  if (!(await neverPublished(store, data))) return null;
  return Response.json({ error: 'Not found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

/** What a visitor sees on a site that is still a draft; nothing of the draft is read. */
export function notPublishedPageOf(store: SiteRef): Response {
  const locale = defaultLocaleOf(store);
  const texts = notPublishedTextsOf(locale);
  return plainPage({ siteName: store.name, locale, title: texts.title, text: texts.text, status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
}

/** The page for a site that is closed, in the language the site starts in. */
export const maintenancePageOf = (store: SiteRef, text: string): Response =>
  maintenanceResponse({ siteName: store.name, locale: defaultLocaleOf(store), text });

/** The answer of a public POST route (a form, an order) while the site is closed; null when it is open. */
export async function refuseWhileClosed(
  store: SiteRef,
  kind: 'json' | 'page',
  data: DataStore = getData(),
): Promise<Response | null> {
  const closed = await liveMaintenance(store, data);
  if (!closed) return null;
  if (kind === 'page') return maintenancePageOf(store, closed.text);
  return Response.json(
    { error: maintenanceTextsOf(defaultLocaleOf(store)).refusal },
    { status: 503, headers: { 'Retry-After': RETRY_AFTER, 'Cache-Control': 'no-store' } },
  );
}
