import { MEDIA_URL_MESSAGE } from './media-url';
import { walkNodes, type PageNode, type ValidationIssue } from './validate';

const KEYS = ['src', 'backgroundImage'] as const;

/** The owner segments of a library address: `[tenant, 'library']` or `[tenant, 'websites', site]`. */
function ownerOf(value: string): string[] | undefined {
  const at = value.indexOf('/media/');
  if (at < 0 || !(at === 0 || value.startsWith('https://'))) return undefined;
  const [tenant, kind, site] = value.slice(at + '/media/'.length).split('/');
  if (!tenant || (kind !== 'library' && kind !== 'websites')) return undefined;
  return kind === 'library' ? [tenant, 'library'] : [tenant, 'websites', site ?? ''];
}

/**
 * Pictures of another tenant's library, or of another site's. The schema cannot tell them apart from the page's own, because it
 * does not know whose page it checks; the server does, and calls this before it keeps the page.
 */
export function foreignMediaIssues(content: PageNode[], tenantId: string, websiteId: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  walkNodes(content, (node, info) => {
    for (const key of KEYS) {
      const value = (node.props as Record<string, unknown>)[key];
      if (typeof value !== 'string') continue;
      const owner = ownerOf(value);
      if (!owner) continue;
      const mine = owner[0] === tenantId && (owner[1] === 'library' || owner[2] === websiteId);
      if (!mine) issues.push({ path: `${info.path}.props.${key}`, message: MEDIA_URL_MESSAGE });
    }
  });
  return issues;
}
