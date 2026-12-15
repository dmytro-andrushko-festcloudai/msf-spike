/** The languages a site can be offered in; the list is closed so that a language code is never free text. */
export const SUPPORTED_LOCALES = ['uk', 'en', 'pl'] as const;
export type SiteLocale = (typeof SUPPORTED_LOCALES)[number];

/** Each language by its own name, as its speakers write it. */
export const LOCALE_NAMES: Record<SiteLocale, string> = {
  uk: 'Українська', // uk-input: the language's own name
  en: 'English',
  pl: 'Polski',
};

export const MAX_SITE_LOCALES = 5;

export const isSiteLocale = (value: unknown): value is SiteLocale => typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);

/** An address like `en` or `pt-br` would be read as a language prefix, so no page may have one. */
export const isLocaleLikeSlug = (slug: string): boolean => /^[a-z]{2}(?:-[a-z]{2})?$/.test(slug);
