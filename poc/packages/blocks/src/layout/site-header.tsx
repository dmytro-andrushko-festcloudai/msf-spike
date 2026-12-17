import { ColorValue, isMediaUrl, withMediaBase } from '@msf/block-schema';
import { t } from '../i18n/t';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { ICON_SHAPES } from '../primitives/icons';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import { CartCount } from './cart-count';
import { HeaderDrawer } from './header-drawer';
import { HeaderOverlay } from './header-overlay';
import { LanguageMenu } from './language-menu';
import { shownLanguages, type LanguageLink } from './shown-languages';
import { ButtonLink, MenuList, isSiteHref, usableItems, type HeaderButton, type MenuItem } from './site-menu';
import styles from './site-header.module.css';

const LAYOUTS = ['classic', 'centered', 'split', 'minimal'] as const;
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
  /** Whether the page shown is the home page; the host knows, the block only reads it. */
  home?: boolean;
  /** Where the header lies over the first section: not at all, on the home page only, or on every page. */
  overlay?: string;
  /** The colour of the text and icons while the header is transparent. */
  textColor?: string;
  /** What the header does once the page is scrolled: gets its normal fill (`solid`) or stays transparent. */
  afterScroll?: string;
  /** The colour of the soft gradient behind a header that fades out; a theme colour or hex. */
  fadeColor?: string;
}

const OVERLAYS = ['off', 'home', 'all'] as const;
const TEXT_COLORS = ['light', 'dark'] as const;

const AFTER = ['solid', 'transparent', 'fade'] as const;

const heightOf = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(LOGO_HEIGHT.max, Math.max(LOGO_HEIGHT.min, Math.round(value))) : LOGO_HEIGHT.fallback);

// Without script the burger cannot open, so a narrow screen shows the menu itself under the logo.
// Without script nothing can turn the transparent header solid on scroll, so it keeps its normal look and goes back into the page flow:
// the zone takes its height again, and a solid bar does not cover the top of the first section.
const OVERLAY_NO_SCRIPT_CSS = (() => {
  const block = '[data-site-header][data-overlay][data-overlay][data-overlay]';
  return `#site-header:has(> ${block}),[data-puck-component='site-header']:has(> ${block}){height:auto;min-height:0;max-height:none}${block}{position:relative !important;background:var(--color-bg);color:var(--color-text)}`;
})();

const NO_SCRIPT_CSS = (() => {
  const root = '[data-site-header][data-site-header]';
  const show = `${root} [data-header-menu][data-header-menu]{display:block}${root} [data-header-actions] > :not([data-header-burger]){display:inline-flex}${root} [data-header-burger][data-header-burger]{display:none}`;
  const split = `${root}[data-layout=split] [data-split][data-split]{display:flex;flex-direction:column;align-items:center}${root}[data-layout=split] [data-split-left][data-split-left]{display:flex}${root}[data-layout=split] [data-split] ul[class]{display:flex}`;
  return `@container msf (max-width: 1024px){${show}${split}}${show.replaceAll(root, `${root}[data-layout=minimal]`)}`;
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
  home = false,
  overlay,
  textColor,
  afterScroll,
  fadeColor,
  editor,
  dragRef,
  ...props
}: SiteHeaderProps) {
  const { className, atoms, custom } = styleOf('SiteHeader', { id, ...props }, { editor, mediaBase });
  const kind = LAYOUTS.find((l) => l === layout) ?? 'classic';
  const items = usableItems(ownItems);
  const button = cta && typeof cta.label === 'string' && cta.label.trim() !== '' && isSiteHref(cta.href) ? cta : undefined;
  const shown = showLanguageSwitcher === false ? [] : shownLanguages(languages, editor);
  const name = siteName || t('home', locale);
  const picture = isMediaUrl(logoSrc);
  const menu = items.length > 0;
  const half = Math.ceil(items.length / 2);
  const Shell = menu ? 'nav' : 'div';
  const mode = OVERLAYS.find((o) => o === overlay) ?? 'off';
  // The editor does not know which page it edits, so the canvas shows the home setting as it looks on the home page.
  // Without an id the scroll script cannot find the header to make it solid, so it would stay transparent for good.
  const over = (Boolean(id) || Boolean(editor)) && (mode === 'all' || (mode === 'home' && (home || Boolean(editor))));
  const after = AFTER.find((a) => a === afterScroll) ?? 'solid';
  // Only a value the schema accepts reaches the custom property; anything else leaves the default colour.
  const fade = over && after === 'fade' && ColorValue.safeParse(fadeColor).success ? (fadeColor as string) : undefined;
  const ink = TEXT_COLORS.find((c) => c === textColor) ?? 'light';

  const logoLink = (
    <a className={styles.logo} href={pathPrefix || '/'} aria-label={name}>
      {picture ? <img className={styles.logoImage} src={withMediaBase(logoSrc, mediaBase)} alt={logoAlt ?? ''} style={{ height: `${heightOf(logoHeight)}px` }} /> : <span className={styles.siteName}>{siteName || (editor ? t('siteNamePlaceholder', locale) : '')}</span>}
    </a>
  );
  const language = shown.length > 0 && <LanguageMenu languages={shown} locale={locale} editor={editor} className={styles.barLanguages} />;
  const barItems = (
    <>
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
    </>
  );

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <div id={id} className={`${styles.root} ${className}`} {...(fade ? { style: { ['--header-fade' as string]: fade } } : {})} data-site-header="" data-layout={kind} {...(over ? { 'data-overlay': ink, 'data-after': after } : {})} {...(menu ? {} : { 'data-menu': 'none' })} ref={refOf(editor, dragRef)}>
        {kind === 'split' ? (
          <Shell className={styles.split} data-split="" {...(menu ? { 'aria-label': t('mainMenu', locale) } : {})}>
            <div className={styles.splitLeft} data-split-left="">
              {language}
              {menu && <MenuList items={items.slice(0, half)} className={`${styles.menuList} ${styles.splitList}`} />}
            </div>
            {logoLink}
            <div className={styles.splitRight}>
              {items.length > half && <MenuList items={items.slice(half)} className={`${styles.menuList} ${styles.splitList}`} />}
              <div className={styles.actions} data-header-actions="">
                {barItems}
              </div>
            </div>
          </Shell>
        ) : (
          <>
            {logoLink}
            {menu && (
              <nav className={styles.menu} aria-label={t('mainMenu', locale)} data-header-menu="">
                <MenuList items={items} />
              </nav>
            )}
            <div className={styles.actions} data-header-actions="">
              {language}
              {barItems}
            </div>
          </>
        )}
        {over && !editor && id && <HeaderOverlay headerId={id} solidOnScroll={after === 'solid'} />}
        {!editor && (menu || over) && (
          <noscript>
            <style>{`${over ? OVERLAY_NO_SCRIPT_CSS : ''}${menu ? NO_SCRIPT_CSS : ''}`}</style>
          </noscript>
        )}
      </div>
    </>
  );
}
