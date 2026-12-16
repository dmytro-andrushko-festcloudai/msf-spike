import { MEDIA_URL_MESSAGE } from './media-url';
import { walkNodes, type PageNode, type ValidationIssue } from './validate';

const KEYS = ['src', 'backgroundImage', 'logoSrc'] as const;

/** The owner segments of a library address: `[tenant, 'library']` or `[tenant, 'websites', site]`. */
function ownerOf(value: string): string[] | undefined {
  const at = value.indexOf('/media/');
  if (at < 0 || !(at === 0 || value.startsWith('https://'))) return undefined;
  const [tenant, kind, site] = value.slice(at + '/media/'.length).split('/');
  if (!tenant || (kind !== 'library' && kind !== 'websites')) return undefined;
  return kind === 'library' ? [tenant, 'library'] : [tenant, 'websites', site ?? ''];
}

/** Every address of a library picture a block holds: its own props, and the pictures of the items of a List. */
function picturesOf(node: PageNode): { path: string; value: string }[] {
  const props = node.props as Record<string, unknown>;
  const out: { path: string; value: string }[] = [];
  for (const key of KEYS) if (typeof props[key] === 'string') out.push({ path: key, value: props[key] as string });
  if (node.type === 'List' && Array.isArray(props.items)) {
    props.items.forEach((item, index) => {
      const image = (item as { image?: unknown } | null)?.image;
      if (typeof image === 'string') out.push({ path: `items.${index}.image`, value: image });
    });
  }
  return out;
}

/**
 * Pictures of another tenant's library, or of another site's. The schema cannot tell them apart from the page's own, because it
 * does not know whose page it checks; the server does, and calls this before it keeps the page.
 */
export function foreignMediaIssues(content: PageNode[], tenantId: string, websiteId: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  walkNodes(content, (node, info) => {
    for (const { path, value } of picturesOf(node)) {
      const owner = ownerOf(value);
      if (!owner) continue;
      const mine = owner[0] === tenantId && (owner[1] === 'library' || owner[2] === websiteId);
      if (!mine) issues.push({ path: `${info.path}.props.${path}`, message: MEDIA_URL_MESSAGE });
    }
  });
  return issues;
}

/** Whether a page shows this file: by its address (on the site or behind a CDN host), or by the file id an Image keeps. */
export function usesMedia(content: PageNode[], file: { id: string; url: string }): boolean {
  let found = false;
  walkNodes(content, (node) => {
    if (found) return;
    const props = node.props as Record<string, unknown>;
    if (node.type === 'Image' && props.mediaId === file.id) found = true;
    for (const { value } of picturesOf(node)) {
      if ((value === file.url || value.endsWith(`://${hostOf(value)}${file.url}`))) found = true;
    }
  });
  return found;
}

const hostOf = (value: string) => value.slice(value.indexOf('://') + 3).split('/')[0];
