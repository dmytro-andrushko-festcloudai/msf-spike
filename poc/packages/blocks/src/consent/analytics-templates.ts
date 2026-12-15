import { GA4_ID_RE, GTM_ID_RE, META_PIXEL_ID_RE } from '@msf/block-schema';

/** Every third party host a page may load a script from. Nothing else in the code names one. */
export const ANALYTICS_HOSTS = {
  googleTagManager: 'www.googletagmanager.com',
  metaPixel: 'connect.facebook.net',
} as const;

export interface AnalyticsIds {
  ga4Id?: string;
  gtmId?: string;
  metaPixelId?: string;
}

const valid = (value: unknown, re: RegExp): value is string => typeof value === 'string' && re.test(value);

export const gtagScriptUrl = (id: unknown) =>
  valid(id, GA4_ID_RE) ? `https://${ANALYTICS_HOSTS.googleTagManager}/gtag/js?id=${encodeURIComponent(id)}` : undefined;

export const gtmScriptUrl = (id: unknown) =>
  valid(id, GTM_ID_RE) ? `https://${ANALYTICS_HOSTS.googleTagManager}/gtm.js?id=${encodeURIComponent(id)}` : undefined;

export const metaPixelScriptUrl = (id: unknown) =>
  valid(id, META_PIXEL_ID_RE) ? `https://${ANALYTICS_HOSTS.metaPixel}/en_US/fbevents.js` : undefined;

const ATTRIBUTES = {
  ga4Id: 'data-msf-ga4',
  gtmId: 'data-msf-gtm',
  metaPixelId: 'data-msf-pixel',
} as const;
export const ANALYTICS_MARKER_SELECTOR = '[data-msf-analytics]';

/**
 * The ids travel to the browser as attributes of a hidden element, not as props of a client component: props would
 * be written into the page's inline flight scripts, and no inline script of the page may hold an id.
 */
export function analyticsMarker(plan: AnalyticsIds): Record<string, string> {
  const out: Record<string, string> = { 'data-msf-analytics': '' };
  if (plan.ga4Id !== undefined) out[ATTRIBUTES.ga4Id] = plan.ga4Id;
  if (plan.gtmId !== undefined) out[ATTRIBUTES.gtmId] = plan.gtmId;
  if (plan.metaPixelId !== undefined) out[ATTRIBUTES.metaPixelId] = plan.metaPixelId;
  return out;
}

/** Reads the marker back, checking each id again. */
export function planOfMarker(el: Element | null): AnalyticsIds {
  if (!el) return {};
  const ga4Id = el.getAttribute(ATTRIBUTES.ga4Id);
  const gtmId = el.getAttribute(ATTRIBUTES.gtmId);
  const metaPixelId = el.getAttribute(ATTRIBUTES.metaPixelId);
  return {
    ...(valid(ga4Id, GA4_ID_RE) ? { ga4Id } : {}),
    ...(valid(gtmId, GTM_ID_RE) ? { gtmId } : {}),
    ...(valid(metaPixelId, META_PIXEL_ID_RE) ? { metaPixelId } : {}),
  };
}
