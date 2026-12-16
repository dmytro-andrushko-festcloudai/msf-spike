'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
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
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const accept = useRef<HTMLButtonElement>(null);
  const settings = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const stored = consentOf(document.cookie);
    setChoice(stored);
    setAsking(stored === undefined);
    setLive(true);
  }, []);

  if (!live) return null;

  const choose = (value: Consent) => {
    document.cookie = consentCookie(value, window.location.protocol === 'https:');
    window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
    setChoice(value);
    setAsking(false);
  };

  return (
    <>
      <AnalyticsLoader />
      {/* The banner is not the visitor's decision to dismiss: Escape and a click outside leave it open, and the page behind stays usable. */}
      <div ref={setBox} />
      <Dialog.Root modal={false} open={asking} disablePointerDismissal>
        <Dialog.Portal container={box}>
          <Dialog.Popup className={styles.banner} initialFocus={accept} finalFocus={settings}>
            <Dialog.Title render={<p />} className={styles.title}>
              {t('consentTitle', locale)}
            </Dialog.Title>
            <Dialog.Description render={<p />} className={styles.text}>
              {t('consentText', locale)}
            </Dialog.Description>
            <div className={styles.buttons}>
              <button ref={accept} type="button" className={styles.button} onClick={() => choose('granted')}>
                {t('accept', locale)}
              </button>
              <button type="button" className={styles.button} onClick={() => choose('denied')}>
                {t('decline', locale)}
              </button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      {!asking && (
        <button
          ref={settings}
          type="button"
          className={styles.settings}
          data-consent={choice}
          onClick={() => setAsking(true)}
        >
          {t('cookieSettings', locale)}
        </button>
      )}
    </>
  );
}
