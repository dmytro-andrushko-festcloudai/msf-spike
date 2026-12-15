/** The site's header and footer are ordinary blocks at the top of a page; these ids and tags are what mark them. */
export const LAYOUT_PARTS = {
  header: { id: 'site-header', as: 'header' },
  footer: { id: 'site-footer', as: 'footer' },
} as const;

export type LayoutPart = keyof typeof LAYOUT_PARTS;

export const layoutPartOf = (node: { props: { id: string } }): LayoutPart | undefined =>
  (Object.keys(LAYOUT_PARTS) as LayoutPart[]).find((part) => LAYOUT_PARTS[part].id === node.props.id);
