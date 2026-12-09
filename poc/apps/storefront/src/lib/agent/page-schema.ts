import { BLOCK_TYPES, blocksJsonSchema } from '@poc/block-schema';

export const MAX_PAGE_TITLE = 60;
export const MAX_PAGE_DESCRIPTION = 160;

/** Shared by the CLI and API page prompts. */
export const PAGE_SEO_INSTRUCTION = `Fill root.props.title (at most ${MAX_PAGE_TITLE} characters: the page's own title, without the site name) and root.props.description (at most ${MAX_PAGE_DESCRIPTION} characters) for every page you create. If the brief shows the page's current title or description, keep them unless the request asks to change them.`;

export function pageJsonSchema() {
  const perBlock = blocksJsonSchema();
  const variants = BLOCK_TYPES.map((type) => {
    const { $schema: _omit, ...props } = perBlock[type] as Record<string, unknown>;
    const properties = { ...((props.properties as object | undefined) ?? {}), id: { type: 'string', minLength: 1 } };
    return {
      type: 'object',
      properties: { type: { const: type }, props: { ...props, properties } },
      required: ['type', 'props'],
    };
  });
  return {
    type: 'object',
    properties: {
      content: { type: 'array', items: { oneOf: variants } },
      root: {
        type: 'object',
        properties: {
          props: {
            type: 'object',
            properties: {
              title: { type: 'string', maxLength: MAX_PAGE_TITLE },
              description: { type: 'string', maxLength: MAX_PAGE_DESCRIPTION },
            },
          },
        },
        required: ['props'],
      },
    },
    required: ['content', 'root'],
  };
}
