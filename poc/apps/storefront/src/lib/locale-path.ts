import { isSafeHrefValue, isSiteLocale } from '@msf/block-schema';

/** Set by the proxy for every site request, replacing whatever the browser sent. */
export const SITE_LOCALE_HEADER = 'x-site-locale';

/** Set by the proxy on the address of one language's sitemap, naming that language. */
export const SITEMAP_LOCALE_HEADER = 'x-site-sitemap';

export type LocaleRoute = { kind: 'serve'; locale: string; path: string } | { kind: 'redirect'; location: string };

type SiteLocales = { locales: readonly string[] };

const defaultOf = (site: SiteLocales) => site.locales[0] ?? 'en';

// A leading `//` or `/\` would be read by a browser as another host.
const local = (path: string) => `/${path.replace(/^[/\\]+/, '')}`;

/**
 * The first segment is a language prefix only when it is one of the site's languages; any other code is a page
 * address, so `/de/about` stays a page called `de`. The default language has no prefix, and its prefix answers 308
 * to the same address without it, so a page has one address.
 */
export function parseLocalePath(pathname: string, site: SiteLocales): LocaleRoute {
  const match = /^\/([^/]*)(\/.*)?$/.exec(pathname);
  const first = match?.[1]?.toLowerCase() ?? '';
  const rest = match?.[2] ?? '/';
  const fallback = defaultOf(site);
  if (!isSiteLocale(first) || !site.locales.includes(first)) return { kind: 'serve', locale: fallback, path: pathname };
  if (first === fallback) return { kind: 'redirect', location: local(rest) };
  if (match?.[1] !== first) return { kind: 'redirect', location: `/${first}${rest === '/' ? '' : local(rest)}` };
  return { kind: 'serve', locale: first, path: local(rest) };
}

/** The address of a site path in a language: the default one has no prefix. */
export function localePath(path: string, locale: string, site: SiteLocales): string {
  if (locale === defaultOf(site)) return path;
  return path === '/' ? `/${locale}` : `/${locale}${path}`;
}

/** What goes before a site path in a language: nothing in the default one, and only a language the site has. */
export function pathPrefix(locale: string, site: SiteLocales): string {
  return isSiteLocale(locale) && site.locales.includes(locale) && locale !== defaultOf(site) ? `/${locale}` : '';
}

// Files and the storefront's own endpoints are served the same in every language.
const NOT_A_PAGE = /^\/(media|stock|api|block-assets|_next|_blocks|_preview)(?=[/?#]|$)/;

/**
 * An address of a page of the site, written in a language, with that language's prefix. An external address, an
 * anchor, an unsafe value, a file, and an address that already names a language of the site stay as they are, so
 * the result is never a protocol relative or backslash address.
 */
export function prefixHref(href: string, locale: string, site: SiteLocales): string {
  const prefix = pathPrefix(locale, site);
  if (prefix === '' || !isSafeHrefValue(href) || !href.startsWith('/') || NOT_A_PAGE.test(href)) return href;
  const first = /^\/([^/?#]*)/.exec(href)?.[1]?.toLowerCase() ?? '';
  if (isSiteLocale(first) && site.locales.includes(first)) return href;
  return href === '/' ? prefix : `${prefix}${/^\/[?#]/.test(href) ? href.slice(1) : href}`;
}

/** The page with every `href` it holds, in any block or list, prefixed; the page it was given is not changed. */
export function prefixLinks<T>(page: T, locale: string, site: SiteLocales): T {
  if (pathPrefix(locale, site) === '') return page;
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (node === null || typeof node !== 'object') return node;
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [key, key === 'href' && typeof value === 'string' ? prefixHref(value, locale, site) : walk(value)]),
    );
  };
  return walk(page) as T;
}

/**
 * The language of `/<language>/sitemap.xml`, for any language of the site. The default one is included, though its
 * prefix otherwise redirects: `/sitemap.xml` is the index, so its list needs an address of its own.
 */
export function sitemapLocaleOf(pathname: string, site: SiteLocales): string | null {
  const code = /^\/([a-z]{2})\/sitemap\.xml$/.exec(pathname)?.[1];
  return code && isSiteLocale(code) && site.locales.includes(code) ? code : null;
}
