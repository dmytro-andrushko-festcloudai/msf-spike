import { LOCALE_NAMES, MAX_SITE_LOCALES, SUPPORTED_LOCALES, isSiteLocale } from '@msf/block-schema';
import { NOT_FOUND_SLUG, isSystemSlug, type LocaleSummary, type Store } from '@msf/data';
import { getData } from './data';
import { hasLanguageSwitcher } from './language-links';

const nameOf = (locale: string) => (isSiteLocale(locale) ? LOCALE_NAMES[locale] : locale);

/** The pages the owner can see in each language: the cart, checkout and 404 pages come with a language and are not counted. */
async function ownPages(tenantId: string, storeId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const p of await getData().pages.list(tenantId, storeId)) {
    if (p.status === 'removed' || isSystemSlug(p.slug) || p.slug === NOT_FOUND_SLUG) continue;
    counts[p.locale] = (counts[p.locale] ?? 0) + 1;
  }
  return counts;
}

const pagesIn = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`;

/**
 * What the owner sees of the languages: each one with what changing it costs in plain words, the languages that can
 * still be added, and, once there is more than one, the offer to put a language switcher into the header.
 */
export async function localesView(tenantId: string, storeId: string, locales?: LocaleSummary[]) {
  const data = getData();
  const store = await data.stores.get(tenantId, storeId);
  const summaries = locales ?? (await data.locales.list(tenantId, storeId));
  const own = await ownPages(tenantId, storeId);
  return {
    locales: summaries.map((l) => ({
      ...l,
      defaultWarning: l.isDefault ? null : `Addresses without a language prefix will show ${l.name}`,
      deleteWarning: l.isDefault ? null : `This deletes ${pagesIn(own[l.locale] ?? 0)} in ${l.name} and its standard pages, removes ${l.name} from earlier published versions so a rollback cannot bring it back, and cannot be undone`,
    })),
    available: store.locales.length >= MAX_SITE_LOCALES ? [] : SUPPORTED_LOCALES.filter((code) => !store.locales.includes(code)).map((locale) => ({ locale, name: nameOf(locale) })),
    maxLocales: MAX_SITE_LOCALES,
    suggestion: switcherSuggestion(store),
  };
}

/** The languages whose header has no switcher, while the site has more than one language. */
function switcherSuggestion(store: Store) {
  if (store.locales.length < 2) return null;
  const without = store.locales.filter((code) => !hasLanguageSwitcher(store.layouts?.[code]?.header));
  if (without.length === 0) return null;
  return {
    block: 'LanguageSwitcher',
    where: 'header',
    locales: without,
    message: 'Add a language switcher to the header so visitors can change language.',
  };
}
