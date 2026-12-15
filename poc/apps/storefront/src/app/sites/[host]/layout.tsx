import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ConsentGate } from '@msf/blocks';
import { SEARCH_CONSOLE_CODE_RE } from '@msf/block-schema';
import { settingsOrDefault } from '@msf/data';
import { analyticsPlan } from '../../../lib/analytics';
import { cachedLiveSettings } from '../../../lib/cache';
import { getData } from '../../../lib/data';
import { requestLocale } from '../../../lib/request-locale';
import { resolveSite } from '../../../lib/site';

type Params = Promise<{ host: string }>;

/**
 * The site's Search Console verification tag. It comes from the live settings only, and the stored code is checked
 * again here, so nothing but a code of the allowed form can reach the head.
 */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const site = await resolveSite((await params).host);
  if (!site) return {};
  const live = await cachedLiveSettings(site.storeId);
  const code = live ? settingsOrDefault(live).analytics?.searchConsole : undefined;
  return code !== undefined && SEARCH_CONSOLE_CODE_RE.test(code) ? { verification: { google: code } } : {};
}

/**
 * Asks about tracking only when the published settings have a tracking id. What the visitor chose is read in the
 * browser, so this page is the same for everyone. The site's not-found page is inside this layout too.
 */
export default async function SiteLayout({ children, params }: { children: ReactNode; params: Params }) {
  const site = await resolveSite((await params).host);
  const live = site ? await cachedLiveSettings(site.storeId) : null;
  if (!site || Object.keys(analyticsPlan(live)).length === 0) return children;
  const store = await getData().stores.get(site.tenantId, site.storeId);
  return (
    <>
      {children}
      <ConsentGate locale={await requestLocale(store)} />
    </>
  );
}
