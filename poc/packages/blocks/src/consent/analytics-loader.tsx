'use client';

import { useEffect } from 'react';
import { consentOf } from './consent';
import { ANALYTICS_MARKER_SELECTOR, gtagScriptUrl, gtmScriptUrl, metaPixelScriptUrl, planOfMarker } from './analytics-templates';

export const CONSENT_CHANGED_EVENT = 'msf-consent';

type Fbq = ((...args: unknown[]) => void) & {
  queue: unknown[];
  push: unknown;
  loaded: boolean;
  version: string;
};
interface Tracking {
  dataLayer?: unknown[];
  fbq?: Fbq;
  _fbq?: Fbq;
  __msfLoaded?: Set<string>;
  [flag: string]: unknown;
}

function addScript(doc: Document, src: string) {
  const script = doc.createElement('script');
  script.async = true;
  script.src = src;
  doc.head.append(script);
}

/**
 * Adds the tracking scripts the page asked for, but only while the stored cookie says `granted`; the cookie is read
 * here, not taken from the banner, because cookies can be blocked and another tab can change the choice.
 */
export function loadAnalytics(doc: Document, win: Window & Tracking) {
  const granted = consentOf(doc.cookie) === 'granted';
  const plan = planOfMarker(doc.querySelector(ANALYTICS_MARKER_SELECTOR));
  if (!granted) {
    if (win.__msfLoaded?.has('ga4') && plan.ga4Id) win[`ga-disable-${plan.ga4Id}`] = true;
    return;
  }
  const loaded = (win.__msfLoaded ??= new Set());
  if (plan.ga4Id) win[`ga-disable-${plan.ga4Id}`] = false;

  const ga4 = gtagScriptUrl(plan.ga4Id);
  if (ga4 && !loaded.has('ga4')) {
    loaded.add('ga4');
    const layer = (win.dataLayer ??= []);
    const gtag = function (..._args: unknown[]) {
      // gtag.js only understands the arguments object, not an array
      layer.push(arguments);
    };
    gtag('js', new Date());
    gtag('config', plan.ga4Id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    addScript(doc, ga4);
  }

  const gtm = gtmScriptUrl(plan.gtmId);
  if (gtm && !loaded.has('gtm')) {
    loaded.add('gtm');
    (win.dataLayer ??= []).push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    addScript(doc, gtm);
  }

  const pixel = metaPixelScriptUrl(plan.metaPixelId);
  if (pixel && !loaded.has('pixel')) {
    loaded.add('pixel');
    const fbq = function (...args: unknown[]) {
      if ((fbq as Fbq & { callMethod?: (...a: unknown[]) => void }).callMethod)
        (fbq as Fbq & { callMethod: (...a: unknown[]) => void }).callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];
    win.fbq = fbq;
    win._fbq ??= fbq;
    fbq('init', plan.metaPixelId);
    fbq('track', 'PageView');
    addScript(doc, pixel);
  }
}

export function AnalyticsLoader() {
  useEffect(() => {
    const run = () => loadAnalytics(document, window as unknown as Window & Tracking);
    run();
    window.addEventListener(CONSENT_CHANGED_EVENT, run);
    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.removeEventListener(CONSENT_CHANGED_EVENT, run);
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);
  return null;
}
