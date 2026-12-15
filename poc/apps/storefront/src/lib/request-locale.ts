import { isSiteLocale } from '@msf/block-schema';
import { defaultLocaleOf, type Store } from '@msf/data';
import { headers } from 'next/headers';
import { SITE_LOCALE_HEADER } from './locale-path';

/** The language the proxy read from the address, only when it is one the site has. */
export async function requestLocale(store: Pick<Store, 'locales'>): Promise<string> {
  const value = (await headers()).get(SITE_LOCALE_HEADER);
  return isSiteLocale(value) && store.locales.includes(value) ? value : defaultLocaleOf(store);
}

/** For the root layout, which has no site: any language of the closed list, else English. */
export async function htmlLang(): Promise<string> {
  const value = (await headers()).get(SITE_LOCALE_HEADER);
  return isSiteLocale(value) ? value : 'en';
}
