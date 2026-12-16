import { isMediaUrl, withMediaBase } from '@msf/block-schema';
import { t } from '../i18n/t';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { ICON_SHAPES } from '../primitives/icons';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import { isSafeHref } from '../link';
import { CartCount } from './cart-count';
import { HeaderDrawer } from './header-drawer';
import { LanguageMenu } from './language-menu';
import { shownLanguages, type LanguageLink } from './shown-languages';
import { ButtonLink, MenuList, usableItems, type HeaderButton, type MenuItem } from './site-menu';
import styles from './site-header.module.css';

const LAYOUTS = ['classic', 'centered', 'minimal'] as const;
const LOGO_HEIGHT = { min: 16, max: 96, fallback: 40 };

export interface SiteHeaderProps extends PrimitiveProps {
  layout?: string;
  logoSrc?: string;
  logoAlt?: string;
  logoHeight?: number;
  items?: MenuItem[];
  showCart?: boolean;
  showLanguageSwitcher?: boolean;
  cta?: HeaderButton;
  /** The published languages with this page's address in each; the host decides, the block only draws. */
  languages?: LanguageLink[];
  /** The language of the page shown. */
  locale?: string;
  siteName?: string;
  mediaBase?: string;
  /** Goes before the address of a page of the site in this language; empty in the default language. */
  pathPrefix?: string;
}

const heightOf = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(LOGO_HEIGHT.max, Math.max(LOGO_HEIGHT.min, Math.round(value))) : LOGO_HEIGHT.fallback);

// Without script the burger cannot open, so a narrow screen shows the menu itself under the logo.
const NO_SCRIPT_CSS = (() => {
  const root = '[data-site-header][data-site-header]';
  const show = `${root} [data-header-menu][data-header-menu]{display:block}${root} [data-header-actions] > :not([data-header-burger]){display:inline-flex}${root} [data-header-burger][data-header-burger]{display:none}`;
  return `@container msf (max-width: 1024px){${show}}${show.replaceAll(root, `${root}[data-layout=minimal]`)}`;
})();

export function SiteHeader({
  id,
  layout,
  logoSrc,
  logoAlt,
  logoHeight,
  items: ownItems,
  showCart,
  showLanguageSwitcher,
  cta,
  languages,
  locale = 'en',
  siteName,
  mediaBase,
  pathPrefix = '',
  editor,
  dragRef,
  ...props
}: SiteHeaderProps) {
  const { className, atoms, custom } = styleOf('SiteHeader', { id, ...props }, { editor, mediaBase });
  const kind = LAYOUTS.find((l) => l === layout) ?? 'classic';
  const items = usableItems(ownItems);
  const button = cta && typeof cta.label === 'string' && cta.label.trim() !== '' && isSafeHref(cta.href) ? cta : undefined;
  const shown = showLanguageSwitcher === false ? [] : shownLanguages(languages, editor);
  const name = siteName || t('home', locale);
  const picture = isMediaUrl(logoSrc);
  const menu = items.length > 0;

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <div id={id} className={`${styles.root} ${className}`} data-site-header="" data-layout={kind} {...(menu ? {} : { 'data-menu': 'none' })} ref={refOf(editor, dragRef)}>
        <a className={styles.logo} href={pathPrefix || '/'} aria-label={name}>
          {picture ? <img className={styles.logoImage} src={withMediaBase(logoSrc, mediaBase)} alt={logoAlt ?? ''} style={{ height: `${heightOf(logoHeight)}px` }} /> : <span className={styles.siteName}>{siteName || (editor ? t('siteNamePlaceholder', locale) : '')}</span>}
        </a>
        {menu && (
          <nav className={styles.menu} aria-label={t('mainMenu', locale)} data-header-menu="">
            <MenuList items={items} />
          </nav>
        )}
        <div className={styles.actions} data-header-actions="">
          {shown.length > 0 && <LanguageMenu languages={shown} locale={locale} editor={editor} className={styles.barLanguages} />}
          {button && <ButtonLink button={button} className={`${styles.cta} ${styles.barCta}`} />}
          {showCart && (
            <a className={styles.cart} href={`${pathPrefix}/cart`}>
              <svg className={styles.cartIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                {ICON_SHAPES.cart}
              </svg>
              <span className={styles.sr}>{t('cart', locale)}</span>
              {!editor && <CartCount locale={locale} />}
            </a>
          )}
          {menu &&
            (editor ? (
              <span className={styles.burger} aria-hidden="true">
                <svg className={styles.burgerIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
                  {ICON_SHAPES.menu}
                </svg>
              </span>
            ) : (
              <HeaderDrawer items={items} languages={shown} locale={locale} cta={button} />
            ))}
        </div>
        {menu && !editor && (
          <noscript>
            <style>{NO_SCRIPT_CSS}</style>
          </noscript>
        )}
      </div>
    </>
  );
}
