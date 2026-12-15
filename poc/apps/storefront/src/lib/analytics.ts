import { GA4_ID_RE, GTM_ID_RE, META_PIXEL_ID_RE } from '@msf/block-schema';
import { settingsOrDefault, type SiteSettings } from '@msf/data';

export interface AnalyticsPlan {
  ga4Id?: string;
  gtmId?: string;
  metaPixelId?: string;
}

const valid = (value: unknown, re: RegExp): value is string => typeof value === 'string' && re.test(value);

/** The tracking ids a page may use. Each one is checked again here, so a hand edited state cannot put anything else in a script address. */
export function analyticsPlan(settings: SiteSettings | null | undefined): AnalyticsPlan {
  const analytics = settingsOrDefault(settings ?? undefined).analytics;
  return {
    ...(valid(analytics?.ga4Id, GA4_ID_RE) ? { ga4Id: analytics.ga4Id } : {}),
    ...(valid(analytics?.gtmId, GTM_ID_RE) ? { gtmId: analytics.gtmId } : {}),
    ...(valid(analytics?.metaPixelId, META_PIXEL_ID_RE) ? { metaPixelId: analytics.metaPixelId } : {}),
  };
}
