'use client';

import { useEffect, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { t } from '../i18n/t';
import { updateHeaderBottom, usePortalContainer } from '../popup/portal-host';
import { ICON_SHAPES } from '../primitives/icons';
import { LanguageList } from './language-list';
import type { LanguageLink } from './shown-languages';
import { ButtonLink, MenuList, usableItems, type HeaderButton, type MenuItem } from './site-menu';
import styles from './site-header.module.css';

export interface HeaderDrawerProps {
  items: MenuItem[];
  languages?: LanguageLink[];
  locale: string;
  cta?: HeaderButton;
}

/** The menu of a narrow screen: a button and a panel in the popup host, placed under the header, with the same items as the desktop row. */
export function HeaderDrawer({ items, languages = [], locale, cta }: HeaderDrawerProps) {
  const [open, setOpen] = useState(false);
  const container = usePortalContainer();
  const close = () => setOpen(false);
  const change = (next: boolean) => {
    if (next) updateHeaderBottom();
    setOpen(next);
  };

  // The header can change height (a wrapped logo, a rotated phone) while the panel is open.
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', updateHeaderBottom);
    return () => window.removeEventListener('resize', updateHeaderBottom);
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Trigger className={styles.burger} data-header-burger="" aria-label={t('openMenu', locale)}>
        <svg className={styles.burgerIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          {ICON_SHAPES.menu}
        </svg>
      </Dialog.Trigger>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.panel} aria-label={t('menu', locale)}>
          <Dialog.Close className={styles.close} aria-label={t('closeMenu', locale)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Dialog.Close>
          <nav aria-label={t('mainMenu', locale)}>
            <MenuList items={usableItems(items)} className={styles.panelList} onNavigate={close} />
          </nav>
          {languages.length > 0 && (
            <nav aria-label={t('language', locale)} className={styles.panelLanguages}>
              <LanguageList languages={languages} locale={locale} className={styles.panelList} onNavigate={close} />
            </nav>
          )}
          {cta && <ButtonLink button={cta} className={`${styles.cta} ${styles.panelCta}`} onNavigate={close} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
