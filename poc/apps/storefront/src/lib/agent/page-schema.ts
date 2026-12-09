import { pageJsonSchema as buildPageJsonSchema } from '@poc/block-schema';

export const MAX_PAGE_TITLE = 60;
export const MAX_PAGE_DESCRIPTION = 160;

/** Shared by the CLI and API page prompts. */
export const PAGE_SEO_INSTRUCTION = `Fill root.props.title (at most ${MAX_PAGE_TITLE} characters: the page's own title, without the site name) and root.props.description (at most ${MAX_PAGE_DESCRIPTION} characters) for every page you create. If the brief shows the page's current title or description, keep them unless the request asks to change them.`;

export const PAGE_TREE_INSTRUCTION =
  'A page is a tree: a Stack block holds other blocks in props.children (nest Stacks to build rows, columns and sections); every id must be unique across the whole tree.';

export function pageJsonSchema() {
  return buildPageJsonSchema({ title: MAX_PAGE_TITLE, description: MAX_PAGE_DESCRIPTION });
}
