'use client';

import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n/t';
import { AnalyticsLoader, CONSENT_CHANGED_EVENT } from './analytics-loader';
import { consentCookie, consentOf, type Consent } from './consent';
import styles from './consent-gate.module.css';

/**
 * The visitor's choice about tracking. The server draws nothing, because the choice is in a cookie and the page
 * must be the same for everyone; the choice is read once the page is live.
 */
export function ConsentGate({ locale }: { locale: string }) {
  const [live, setLive] = useState(false);
  const [choice, setChoice] = useState<Consent | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    const stored = consentOf(document.cookie);
    setChoice(stored);
    setAsking(stored === undefined);
    setLive(true);
  }, []);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (asking ? dialog.current?.querySelector('button') : settings.current)?.focus();
  }, [asking]);

  if (!live) return null;

  const choose = (value: Consent) => {
    document.cookie = consentCookie(value, window.location.protocol === 'https:');
    moveFocus.current = true;
    window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
    setChoice(value);
    setAsking(false);
  };

  if (asking) {
    return (
      <>
        <AnalyticsLoader />
        <div ref={dialog} role="dialog" aria-label={t('consentTitle', locale)} className={styles.banner}>
          <p className={styles.title}>{t('consentTitle', locale)}</p>
          <p className={styles.text}>{t('consentText', locale)}</p>
          <div className={styles.buttons}>
            <button type="button" className={styles.button} onClick={() => choose('granted')}>
              {t('accept', locale)}
            </button>
            <button type="button" className={styles.button} onClick={() => choose('denied')}>
              {t('decline', locale)}
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <AnalyticsLoader />
      <button
        ref={settings}
        type="button"
        className={styles.settings}
        data-consent={choice}
        onClick={() => {
          moveFocus.current = true;
          setAsking(true);
        }}
      >
        {t('cookieSettings', locale)}
      </button>
    </>
  );
}
