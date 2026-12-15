import { isSiteLocale } from '@msf/block-schema';

/** Set by the proxy for every site request, replacing whatever the browser sent. */
export const SITE_LOCALE_HEADER = 'x-site-locale';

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
