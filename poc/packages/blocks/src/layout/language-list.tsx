import { LOCALE_NAMES } from '@msf/block-schema';
import type { LanguageLink } from './shown-languages';

export interface LanguageListProps {
  languages: LanguageLink[];
  locale: string;
  className?: string;
  onNavigate?(): void;
}

/** The languages as plain links, each named in its own language; the current one is marked. Server and client both draw it. */
export function LanguageList({ languages, locale, className, onNavigate }: LanguageListProps) {
  return (
    <ul className={className}>
      {languages.map((l) => (
        <li key={l.locale}>
          <a href={l.href} lang={l.locale} hrefLang={l.locale} aria-current={l.locale === locale ? 'true' : undefined} onClick={onNavigate}>
            {LOCALE_NAMES[l.locale as keyof typeof LOCALE_NAMES]}
          </a>
        </li>
      ))}
    </ul>
  );
}
