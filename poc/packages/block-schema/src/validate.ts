import { z } from 'zod';
import { BLOCK_TYPES, blockDefinitions, type BlockType } from './blocks';

export const MAX_PAGE_BYTES = 200_000;

export interface PageData {
  content: { type: BlockType; props: { id: string } & Record<string, unknown> }[];
  root: { props: { title?: string; description?: string } };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ValidationResult = { ok: true; data: PageData } | { ok: false; issues: ValidationIssue[] };

const blockSchemas = BLOCK_TYPES.map((type) => {
  const props = blockDefinitions[type].schema as unknown as z.ZodObject;
  return z.strictObject({
    type: z.literal(type),
    props: props.extend({ id: z.string().min(1) }),
  });
});

const PageSchema = z.strictObject({
  content: z.array(z.discriminatedUnion('type', blockSchemas as [(typeof blockSchemas)[number], ...typeof blockSchemas])),
  root: z.strictObject({
    props: z.strictObject({ title: z.string().optional(), description: z.string().optional() }),
  }),
});

export function validatePage(input: unknown): ValidationResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, issues: [{ path: '', message: 'Сторінка має бути об’єктом' }] };
  }

  let size: number;
  try {
    size = JSON.stringify(input).length;
  } catch {
    return { ok: false, issues: [{ path: '', message: 'Сторінку не можна серіалізувати' }] };
  }
  if (size > MAX_PAGE_BYTES) {
    return { ok: false, issues: [{ path: '', message: `Сторінка завелика (понад ${MAX_PAGE_BYTES} байт)` }] };
  }

  const parsed = PageSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }

  const data = parsed.data as PageData;
  const seen = new Set<string>();
  const issues: ValidationIssue[] = [];
  data.content.forEach((block, index) => {
    const id = block.props.id;
    if (seen.has(id)) {
      issues.push({ path: `content.${index}.props.id`, message: `Дублікат id "${id}"` });
    }
    seen.add(id);
  });
  if (issues.length > 0) return { ok: false, issues };

  return { ok: true, data };
}
