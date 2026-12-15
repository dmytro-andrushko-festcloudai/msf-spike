import { LOCALE_NAMES, isSiteLocale } from '@msf/block-schema';
import { isSafeHref } from '../link';
import { t } from '../i18n/t';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import styles from './language-switcher.module.css';

export interface LanguageLink {
  locale: string;
  href: string;
}

export interface LanguageSwitcherProps extends PrimitiveProps {
  /** The published languages of the site with the address of this page in each; the host decides, the block only draws. */
  languages?: LanguageLink[];
  /** The language of the page shown. */
  locale?: string;
}

// The editor has no site to ask; a plain example shows what the block will be.
const EXAMPLE: LanguageLink[] = [
  { locale: 'uk', href: '#' },
  { locale: 'en', href: '#' },
];

export function LanguageSwitcher({ id, languages, locale = 'en', editor, dragRef, ...props }: LanguageSwitcherProps) {
  const shown = (languages ?? (editor ? EXAMPLE : [])).filter((l) => isSiteLocale(l.locale) && (l.href === '#' ? Boolean(editor) : isSafeHref(l.href) && l.href.startsWith('/') && !l.href.startsWith('//')));
  if (shown.length < 2) return null;
  const { className, atoms, custom } = styleOf('LanguageSwitcher', { id, ...props }, { editor });

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <nav id={id} aria-label={t('language', locale)} className={`${styles.nav} ${className}`} ref={refOf(editor, dragRef)}>
        <ul className={styles.list}>
          {shown.map((l) => (
            <li key={l.locale}>
              <a href={l.href} lang={l.locale} hrefLang={l.locale} aria-current={l.locale === locale ? 'true' : undefined}>
                {LOCALE_NAMES[l.locale as keyof typeof LOCALE_NAMES]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
