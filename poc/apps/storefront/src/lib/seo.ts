import { isSiteLocale } from '@msf/block-schema';
import type { SiteSettings } from '@msf/data';
import { normalizeHost } from './host';
import { localePath } from './locale-path';

const PAGE_TITLE = '%page_title%';

export interface SeoInput {
  pageTitle?: string;
  pageDescription?: string;
  siteName: string;
  seo: SiteSettings['seo'];
}

export function buildMetadata({ pageTitle, pageDescription, siteName, seo }: SeoInput): {
  title: string;
  description: string | undefined;
} {
  const page = pageTitle?.trim() ? pageTitle : '';
  const template = seo.titleTemplate;
  // split/join, not replace: a page title containing "$&" must not be read as a replacement pattern.
  const title = template
    ? template.split(PAGE_TITLE).join(page || siteName)
    : page
      ? `${page} | ${siteName}`
      : siteName;
  return { title, description: pageDescription || seo.description || undefined };
}

const XML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export const xmlEscape = (value: string): string => value.replace(/[&<>"']/g, (c) => XML_ENTITIES[c]!);

/**
 * The origin the site is reached at. The Host header is a request header, so it only decides the port, and only
 * when it names the host the site was resolved by; any other value gives way to that host.
 */
export function siteOrigin(hostHeader: string | null, proto: string | null, resolvedHost: string): string {
  const scheme = proto === 'https' ? 'https' : 'http';
  const match = /^([a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(hostHeader?.trim() ?? '');
  const port = Number(match?.[2]);
  const sameHost = match && normalizeHost(match[1]!) === normalizeHost(resolvedHost);
  const portPart = sameHost && match?.[2] && port >= 1 && port <= 65535 ? `:${port}` : '';
  return `${scheme}://${normalizeHost(resolvedHost) ?? resolvedHost}${portPart}`;
}

type SiteLocales = { locales: readonly string[] };

export interface PageAlternates {
  canonical: string;
  languages?: Record<string, string>;
}

/**
 * The canonical address of a page and, when it is published in more than one language, the address in each of
 * them. Only languages the site has and the page has published are named; `x-default` is the default language.
 */
export function pageAlternates({
  origin,
  site,
  locale,
  path,
  published,
}: {
  origin: string;
  site: SiteLocales;
  locale: string;
  path: string;
  published: readonly string[];
}): PageAlternates {
  const urlIn = (code: string) => `${origin}${localePath(path, code, site)}`;
  const present = site.locales.filter((code) => isSiteLocale(code) && published.includes(code));
  const canonical = urlIn(locale);
  if (present.length < 2) return { canonical };
  const languages = Object.fromEntries(present.map((code) => [code, urlIn(code)]));
  const fallback = site.locales[0];
  if (fallback && present.includes(fallback)) languages['x-default'] = urlIn(fallback);
  return { canonical, languages };
}

/** The languages of the site in which `fetchPublished` finds the page. */
export async function publishedLocalesOf(
  store: { id: string; locales: readonly string[] },
  slug: string,
  fetchPublished: (storeId: string, slug: string, locale: string) => Promise<unknown>,
): Promise<string[]> {
  const found = await Promise.all(store.locales.map(async (code) => ((await fetchPublished(store.id, slug, code)) ? code : null)));
  return found.filter((code): code is string => code !== null);
}

const SITEMAP_NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8"?>';

export function sitemapUrlsetXml(locations: readonly string[]): string {
  return `${XML_HEAD}<urlset xmlns="${SITEMAP_NS}">${locations.map((loc) => `<url><loc>${xmlEscape(loc)}</loc></url>`).join('')}</urlset>`;
}

/** Names the sitemap of each language; the default language's one is under its prefix too, as `/sitemap.xml` is this index. */
export function sitemapIndexXml(origin: string, locales: readonly string[]): string {
  const items = locales.map((code) => `<sitemap><loc>${xmlEscape(`${origin}/${code}/sitemap.xml`)}</loc></sitemap>`).join('');
  return `${XML_HEAD}<sitemapindex xmlns="${SITEMAP_NS}">${items}</sitemapindex>`;
}
