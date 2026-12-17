import { isMediaUrl, withMediaBase } from '@msf/block-schema';
import { t } from '../i18n/t';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { ICON_SHAPES } from '../primitives/icons';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import type { SiteContacts } from '../config';
import { LanguageMenu } from './language-menu';
import { shownLanguages, type LanguageLink } from './shown-languages';
import { usableItems, type MenuItem } from './site-menu';
import styles from './site-footer.module.css';

const LAYOUTS = ['columns', 'simple', 'wide'] as const;
const LOGO_HEIGHT = { min: 16, max: 96, fallback: 40 };

// Brand names are the same in every language.
const SOCIAL: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', linkedin: 'LinkedIn' };

export interface FooterColumn {
  title?: string;
  links?: MenuItem[];
}

export interface FooterSocial {
  icon: string;
  href: string;
}

export interface SiteFooterProps extends PrimitiveProps {
  layout?: string;
  logoSrc?: string;
  logoAlt?: string;
  logoHeight?: number;
  about?: string;
  columns?: FooterColumn[];
  social?: FooterSocial[];
  copyright?: string;
  legalLinks?: MenuItem[];
  showContacts?: boolean;
  showLanguageSwitcher?: boolean;
  /** The published languages with this page's address in each; the host decides, the block only draws. */
  languages?: LanguageLink[];
  /** The language of the page shown. */
  locale?: string;
  siteName?: string;
  mediaBase?: string;
  /** Goes before the address of a page of the site in this language; empty in the default language. */
  pathPrefix?: string;
  /** The e-mail and phone of the site settings; plain text only. */
  site?: SiteContacts;
}

const heightOf = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(LOGO_HEIGHT.max, Math.max(LOGO_HEIGHT.min, Math.round(value))) : LOGO_HEIGHT.fallback);
const text = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value : undefined);

export function SiteFooter({
  id,
  layout,
  logoSrc,
  logoAlt,
  logoHeight,
  about,
  columns,
  social,
  copyright,
  legalLinks,
  showContacts,
  showLanguageSwitcher,
  languages,
  locale = 'en',
  siteName,
  mediaBase,
  pathPrefix = '',
  site,
  editor,
  dragRef,
  ...props
}: SiteFooterProps) {
  const { className, atoms, custom } = styleOf('SiteFooter', { id, ...props }, { editor, mediaBase });
  const kind = LAYOUTS.find((l) => l === layout) ?? 'columns';
  const shownColumns = (Array.isArray(columns) ? columns : []).flatMap((column) => {
    const links = usableItems(column?.links);
    return links.length > 0 ? [{ title: text(column.title), links }] : [];
  });
  const networks = (Array.isArray(social) ? social : []).filter((s) => Object.hasOwn(SOCIAL, s?.icon) && typeof s.href === 'string' && s.href.startsWith('https://') && usableItems([{ label: 'x', href: s.href }]).length > 0);
  const languagesShown = showLanguageSwitcher === false ? [] : shownLanguages(languages, editor);
  const email = showContacts === false ? undefined : text(site?.email);
  const phone = showContacts === false ? undefined : text(site?.phone);
  const hint = editor && showContacts !== false && !email && !phone;
  const name = siteName || t('home', locale);
  const aboutText = text(about);
  const copy = text(copyright);
  const legal = kind === 'wide' ? usableItems(legalLinks) : [];

  const logoLink = (
    <a className={styles.logo} href={pathPrefix || '/'} aria-label={name}>
      {isMediaUrl(logoSrc) ? <img className={styles.logoImage} src={withMediaBase(logoSrc, mediaBase)} alt={logoAlt ?? ''} style={{ height: `${heightOf(logoHeight)}px` }} /> : <span className={styles.siteName}>{siteName || (editor ? t('siteNamePlaceholder', locale) : '')}</span>}
    </a>
  );
  const contactList = (email || phone || hint) && (
    <ul className={styles.contacts} aria-label={t('contacts', locale)} data-footer-contacts="">
      {email && <li data-footer-email="">{email}</li>}
      {phone && <li data-footer-phone="">{phone}</li>}
      {hint && <li className={styles.hint}>{t('contactsPlaceholder', locale)}</li>}
    </ul>
  );
  const socialNav = networks.length > 0 && (
    <nav aria-label={t('socialNetworks', locale)}>
      <ul className={styles.social}>
        {networks.map((s, i) => (
          <li key={`${i}:${s.href}`}>
            <a className={styles.socialLink} href={s.href} aria-label={SOCIAL[s.icon]} rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                {ICON_SHAPES[s.icon as keyof typeof ICON_SHAPES]}
              </svg>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
  const columnsNav = (cls: string | undefined) =>
    shownColumns.length > 0 && (
      <nav className={cls} aria-label={t('footer', locale)}>
        {shownColumns.map((column, i) => (
          <div className={styles.column} key={`${i}:${column.title ?? ''}`}>
            {column.title && <h2 className={styles.title}>{column.title}</h2>}
            <ul className={styles.links}>
              {column.links.map((link, j) => (
                <li key={`${j}:${link.href}`}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    );

  if (kind === 'wide') {
    return (
      <>
        <NodeStyles atoms={atoms} custom={custom} editor={editor} />
        <div id={id} className={`${styles.root} ${className}`} data-site-footer="" data-layout="wide" ref={refOf(editor, dragRef)}>
          <div className={styles.brand}>
            {logoLink}
            {aboutText && <p className={styles.about}>{aboutText}</p>}
          </div>
          {columnsNav(styles.wideColumns)}
          {(contactList || socialNav || languagesShown.length > 0) && (
            <div className={styles.wideContacts}>
              {contactList}
              {socialNav}
              {languagesShown.length > 0 && <LanguageMenu languages={languagesShown} locale={locale} editor={editor} />}
            </div>
          )}
          {(copy || legal.length > 0) && (
            <div className={styles.bottom} data-footer-bottom="">
              {copy && (
                <p className={styles.copyright} data-footer-copyright="">
                  {copy}
                </p>
              )}
              {legal.length > 0 && (
                <nav className={styles.legal} aria-label={t('legal', locale)}>
                  <ul>
                    {legal.map((link, i) => (
                      <li key={`${i}:${link.href}`}>
                        <a href={link.href}>{link.label}</a>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <div id={id} className={`${styles.root} ${className}`} data-site-footer="" data-layout={kind} ref={refOf(editor, dragRef)}>
        <div className={styles.brand}>
          {logoLink}
          {aboutText && <p className={styles.about}>{aboutText}</p>}
          {contactList}
        </div>
        {columnsNav(styles.columns)}
        {(networks.length > 0 || languagesShown.length > 0) && (
          <div className={styles.extras}>
            {socialNav}
            {languagesShown.length > 0 && <LanguageMenu languages={languagesShown} locale={locale} editor={editor} />}
          </div>
        )}
        {copy && (
          <p className={styles.copyright} data-footer-copyright="">
            {copy}
          </p>
        )}
      </div>
    </>
  );
}
