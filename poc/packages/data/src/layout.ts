import type { PageData } from '@msf/block-schema';

/** The header and footer of a site: one copy that every page of it wears. A page stores its own blocks only. */
export interface SiteLayout {
  header: PageData['content'];
  footer: PageData['content'];
}

export const layoutOf = (content: PageData['content']): SiteLayout => ({
  header: content.filter((node) => node.type === 'Header'),
  footer: content.filter((node) => node.type === 'Footer'),
});

export const bodyOf = (data: PageData): PageData => ({
  ...data,
  content: data.content.filter((node) => node.type !== 'Header' && node.type !== 'Footer'),
});

/** The page as it is shown: its own blocks between the site's header and footer. */
export function composePage(layout: SiteLayout, data: PageData): PageData {
  return structuredClone({ ...data, content: [...layout.header, ...bodyOf(data).content, ...layout.footer] });
}

/** What a site starts with where it has no header or footer of its own. */
export const defaultLayout = (name: string, year: number): SiteLayout => ({
  header: [{ type: 'Header', props: { id: 'site-header', logoText: name, links: [] } }],
  footer: [{ type: 'Footer', props: { id: 'site-footer', copyright: `© ${year} ${name}`, links: [] } }],
});
