import { BLOCK_TYPES, blocksJsonSchema } from '@poc/block-schema';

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
        properties: { props: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' } } } },
        required: ['props'],
      },
    },
    required: ['content', 'root'],
  };
}
