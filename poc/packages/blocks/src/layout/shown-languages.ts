import { isSiteLocale } from '@msf/block-schema';
import { isSafeHref } from '../link';

export interface LanguageLink {
  locale: string;
  href: string;
}

// The editor has no site to ask; a plain example shows what the block will be.
export const EXAMPLE_LANGUAGES: LanguageLink[] = [
  { locale: 'uk', href: '#' },
  { locale: 'en', href: '#' },
];

/** The languages a switcher may draw: known languages with an address of this site (`#` only in the editor), and only when there are two or more. */
export function shownLanguages(languages: LanguageLink[] | undefined, editor: boolean | undefined): LanguageLink[] {
  const shown = (languages ?? (editor ? EXAMPLE_LANGUAGES : [])).filter(
    (l) => isSiteLocale(l.locale) && (l.href === '#' ? Boolean(editor) : isSafeHref(l.href) && l.href.startsWith('/') && !l.href.startsWith('//')),
  );
  return shown.length < 2 ? [] : shown;
}
