import { DICTIONARY, type Locale, type MessageKey } from './dictionary';

type Dictionary = Record<Locale, Partial<Record<MessageKey, string>> | undefined>;

const own = (dictionary: Dictionary, locale: string) => (Object.hasOwn(dictionary, locale) ? dictionary[locale] : undefined);

/** The text for a key in the first of: the locale, its language ("uk" for "uk-UA"), English. Never the key itself. */
export function translate(dictionary: Dictionary, key: MessageKey, locale: Locale = 'en'): string {
  const language = locale.split('-')[0] ?? locale;
  return own(dictionary, locale)?.[key] ?? own(dictionary, language)?.[key] ?? own(dictionary, 'en')?.[key] ?? '';
}

export const t = (key: MessageKey, locale?: Locale): string => translate(DICTIONARY, key, locale);
