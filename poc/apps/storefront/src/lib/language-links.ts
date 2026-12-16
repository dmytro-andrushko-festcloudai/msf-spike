import type { Store } from '@msf/data';
import type { LanguageLink } from '@msf/blocks';
import { isSiteLocale } from '@msf/block-schema';
import { cachedPublished } from './cache';
import { localePath } from './locale-path';
import { shopPageServed } from './sitemap';

/** The page the visitor is on, as every language names it; without one the links lead to the home pages. */
export interface HerePage {
  /** The address in the site's default language form, without a prefix: `/about`, or `/` for the home page. */
  path: string;
  /** `''` is the home page. */
  slug: string;
  /** Whether the page is served in a language; by default whether it is published there. */
  served?: (locale: string) => Promise<boolean>;
}

/** Whether the tree holds a block that lists the languages (the Language Switcher or the site header), so the other languages are looked up only for a page that shows them. */
export function hasLanguageSwitcher(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(hasLanguageSwitcher);
  if (node === null || typeof node !== 'object') return false;
  const type = (node as { type?: unknown }).type;
  if (type === 'LanguageSwitcher' || type === 'SiteHeader') return true;
  return Object.values(node).some(hasLanguageSwitcher);
}

/**
 * The published languages of the site, each with the address of this page in it: the page itself when that language
 * published it, else that language's home page. A language with nothing published is left out; the language of
 * the page shown stays in, since it is the one being read.
 */
export async function languageLinksOf(store: Store, locale: string, here: HerePage | null): Promise<LanguageLink[]> {
  const links = await Promise.all(
    store.locales.filter(isSiteLocale).map(async (code): Promise<LanguageLink | null> => {
      const same = here ? await (here.served ? here.served(code) : cachedPublished(store.id, here.slug, code).then(Boolean)) : false;
      if (same && here) return { locale: code, href: localePath(here.path, code, store) };
      if (code === locale || (await cachedPublished(store.id, '', code))) return { locale: code, href: localePath('/', code, store) };
      return null;
    }),
  );
  return links.filter((l): l is LanguageLink => l !== null);
}
