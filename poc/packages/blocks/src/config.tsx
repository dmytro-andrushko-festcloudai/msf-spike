import { z } from 'zod';
import type { Config, Field, Fields } from '@puckeditor/core';
import { BLOCK_TYPES, blockDefinitions, type BlockType } from '@poc/block-schema';
import type { Product } from '@poc/data';
import { blockComponents } from './components';

export interface BlockContext {
  products: (collectionId: string) => Product[];
}

interface JsonSchemaNode {
  type?: string;
  const?: string | number;
  enum?: (string | number)[];
  anyOf?: JsonSchemaNode[];
  properties?: Record<string, JsonSchemaNode>;
  items?: JsonSchemaNode;
  maxLength?: number;
}

const LONG_TEXT_KEYS = new Set(['body', 'answer']);

function optionsOf(node: JsonSchemaNode) {
  const values = node.enum ?? node.anyOf?.map((n) => n.const);
  if (!values || values.some((v) => v === undefined)) return null;
  return (values as (string | number)[]).map((v) => ({ label: String(v), value: v }));
}

function fieldFor(key: string, node: JsonSchemaNode): Field {
  const options = optionsOf(node);
  if (options) return { type: 'select', label: key, options };
  if (node.type === 'number' || node.type === 'integer') return { type: 'number', label: key };
  if (node.type === 'array' && node.items?.properties) {
    return {
      type: 'array',
      label: key,
      arrayFields: fieldsFor(node.items.properties) as never,
    };
  }
  return { type: LONG_TEXT_KEYS.has(key) ? 'textarea' : 'text', label: key };
}

function fieldsFor(properties: Record<string, JsonSchemaNode>): Fields {
  const fields: Record<string, Field> = {};
  for (const [key, node] of Object.entries(properties)) fields[key] = fieldFor(key, node);
  return fields as Fields;
}

function fieldsOfBlock(type: BlockType): Fields {
  const json = z.toJSONSchema(blockDefinitions[type].schema) as JsonSchemaNode;
  return fieldsFor(json.properties ?? {});
}

const noProducts: BlockContext = { products: () => [] };

export function buildPuckConfig(ctx: Partial<BlockContext> = {}): Config {
  const { products } = { ...noProducts, ...ctx };
  const components: Record<string, unknown> = {};

  for (const type of BLOCK_TYPES) {
    const def = blockDefinitions[type];
    const fields = fieldsOfBlock(type);
    const keys = Object.keys(fields);
    const Component = blockComponents[type];

    components[type] = {
      label: def.label,
      fields,
      defaultProps: def.defaults,
      // Puck passes `id` and `puck` (with functions) to render; client components cannot receive those across the RSC boundary.
      render: (props: Record<string, unknown>) => {
        const own = Object.fromEntries(keys.map((k) => [k, props[k]]));
        if (type === 'ProductGrid') {
          own.products = products(String(own.collectionId ?? ''));
        }
        return <Component {...own} />;
      },
    };
  }

  return { components } as unknown as Config;
}
