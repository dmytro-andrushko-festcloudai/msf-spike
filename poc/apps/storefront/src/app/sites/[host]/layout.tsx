import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SEARCH_CONSOLE_CODE_RE } from '@msf/block-schema';
import { settingsOrDefault } from '@msf/data';
import { cachedLiveSettings } from '../../../lib/cache';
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

export default function SiteLayout({ children }: { children: ReactNode }) {
  return children;
}
