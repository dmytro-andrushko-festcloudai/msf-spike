import type { Store } from './types';

/** A site's first language is its default one; there is no separate setting to drift from it. */
export const defaultLocaleOf = (store: Pick<Store, 'locales'>): string => store.locales[0] ?? 'en';
