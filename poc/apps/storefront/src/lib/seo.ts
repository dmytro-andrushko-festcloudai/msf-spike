import type { SiteSettings } from '@poc/data';

const PAGE_TITLE = '%page_title%';

export interface SeoInput {
  pageTitle?: string;
  pageDescription?: string;
  siteName: string;
  seo: SiteSettings['seo'];
}

export function buildMetadata({ pageTitle, pageDescription, siteName, seo }: SeoInput): {
  title: string;
  description: string | undefined;
} {
  const page = pageTitle?.trim() ? pageTitle : '';
  const template = seo.titleTemplate;
  // split/join, not replace: a page title containing "$&" must not be read as a replacement pattern.
  const title = template
    ? template.split(PAGE_TITLE).join(page || siteName)
    : page
      ? `${page} | ${siteName}`
      : siteName;
  return { title, description: pageDescription || seo.description || undefined };
}
