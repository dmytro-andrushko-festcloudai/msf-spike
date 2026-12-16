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

// Without script the button does nothing, so the list of links takes its place.
const NO_SCRIPT_CSS = '[data-language-links][data-language-links]{display:block}[data-language-trigger][data-language-trigger]{display:none}';

/**
 * The language list of the header and the footer. It is a list of links, so the popover (a button that discloses
 * links) is used and not a menu, whose role would turn the links into menu items and take away what a link says to a
 * screen reader. The button is the same on the server and in the browser, so nothing moves when the page goes live.
 * The links are also in the server HTML in a list that is not displayed, which a crawler reads, a screen reader skips and the
 * no-script style shows.
 */
export function LanguageMenu({ languages, locale = 'en', editor, className }: LanguageMenuProps) {
  const shown = shownLanguages(languages, editor);
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  // Without the page wrapper the list falls back to the body of the document.
  useEffect(() => setContainer(trigger.current?.closest<HTMLElement>('.theme-root') ?? document.body), []);

  if (shown.length === 0) return null;
  const name = t('language', locale);

  if (editor) {
    return (
      <nav aria-label={name} className={`${styles.plain} ${className ?? ''}`}>
        <LanguageList languages={shown} locale={locale} className={styles.plainList} />
      </nav>
    );
  }

  const current = shown.find((l) => l.locale === locale) ?? shown[0]!;
  const currentName = LOCALE_NAMES[current.locale as keyof typeof LOCALE_NAMES];

  return (
    <div className={`${styles.menu} ${className ?? ''}`}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger ref={trigger} className={styles.trigger} data-language-trigger="" aria-label={`${name}: ${currentName}`}>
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
      <nav className={styles.links} aria-label={name} data-language-links="">
        <LanguageList languages={shown} locale={locale} />
      </nav>
      <noscript>
        <style>{NO_SCRIPT_CSS}</style>
      </noscript>
    </div>
  );
}
