'use client';

import { useEffect, useRef, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { LOCALE_NAMES } from '@msf/block-schema';
import { t } from '../i18n/t';
import { LanguageList } from './language-list';
import { shownLanguages, type LanguageLink } from './shown-languages';
import styles from './language-menu.module.css';

export interface LanguageMenuProps {
  languages?: LanguageLink[];
  /** The language of the page shown. */
  locale?: string;
  editor?: boolean;
  className?: string;
}

/**
 * The language list of the header and the footer. It is a list of links, so the popover (a button that discloses
 * links) is used and not a menu, whose role would turn the links into menu items and take away what a link says to a
 * screen reader. The links are in the server HTML as a plain list, which stays on the page without script; once the
 * page is live the list becomes a button with the list behind it.
 */
export function LanguageMenu({ languages, locale = 'en', editor, className }: LanguageMenuProps) {
  const shown = shownLanguages(languages, editor);
  const [live, setLive] = useState(false);
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const plain = useRef<HTMLElement>(null);

  useEffect(() => {
    if (editor) return;
    setContainer(plain.current?.closest<HTMLElement>('.theme-root') ?? null);
    setLive(true);
  }, [editor]);

  if (shown.length === 0) return null;
  const name = t('language', locale);
  const current = shown.find((l) => l.locale === locale) ?? shown[0]!;
  const currentName = LOCALE_NAMES[current.locale as keyof typeof LOCALE_NAMES];

  if (!live) {
    return (
      <nav aria-label={name} className={`${styles.plain} ${className ?? ''}`} ref={plain}>
        <LanguageList languages={shown} locale={locale} className={styles.plainList} />
      </nav>
    );
  }

  return (
    <div className={`${styles.menu} ${className ?? ''}`}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger className={styles.trigger} aria-label={`${name}: ${currentName}`}>
          <span aria-hidden="true">{currentName}</span>
          <svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </Popover.Trigger>
        <Popover.Portal container={container}>
          <Popover.Positioner side="bottom" align="end" sideOffset={4} className={styles.positioner}>
            <Popover.Popup className={styles.popup} aria-label={name} data-language-list="">
              <LanguageList languages={shown} locale={locale} className={styles.list} onNavigate={() => setOpen(false)} />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
