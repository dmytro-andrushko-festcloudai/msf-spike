import { z } from 'zod';
import { BLOCK_TYPES, blockDefinitions, type BlockType } from './blocks';
import { parseCustomCss } from './custom-css';
import { MAX_DEPTH, MAX_NODES, NodeId } from './layout';
import { PRIMITIVE_TYPES } from './primitives';
import { SECTION_TYPES, SectionSchema } from './sections';

export const MAX_PAGE_BYTES = 200_000;

const isContainer = (type: unknown) => type === 'Stack' || (SECTION_TYPES as readonly unknown[]).includes(type);

export interface PageNode {
  type: BlockType;
  props: { id: string } & Record<string, unknown>;
}

export interface PageData {
  content: PageNode[];
  root: { props: { title?: string; description?: string } };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ValidationResult = { ok: true; data: PageData } | { ok: false; issues: ValidationIssue[] };

export interface WalkInfo {
  /** Dotted path of the node from the page root, e.g. `content.2.props.children.0`. Built on demand. */
  readonly path: string;
  /** 1 for a top-level block. */
  depth: number;
  parent: PageNode | undefined;
  index: number;
}

interface Frame {
  node: PageNode;
  depth: number;
  index: number;
  parent: Frame | undefined;
}

function pathOf(frame: Frame): string {
  const parts: string[] = [];
  for (let f: Frame | undefined = frame; f; f = f.parent) {
    parts.push(String(f.index));
    parts.push(f.parent ? 'props.children' : 'content');
  }
  return parts.reverse().join('.');
}

function childrenOf(node: unknown): unknown[] | undefined {
  if (typeof node !== 'object' || node === null) return undefined;
  const props = (node as { props?: unknown }).props;
  if (typeof props !== 'object' || props === null) return undefined;
  const children = (props as { children?: unknown }).children;
  return Array.isArray(children) ? children : undefined;
}

/** Pre-order, iterative (an explicit stack), so tree depth cannot overflow the call stack. */
export function walkNodes(content: PageNode[], visit: (node: PageNode, info: WalkInfo) => void): void {
  const stack: Frame[] = [];
  for (let i = content.length - 1; i >= 0; i--) stack.push({ node: content[i]!, depth: 1, index: i, parent: undefined });
  while (stack.length > 0) {
    const frame = stack.pop()!;
    visit(frame.node, {
      get path() {
        return pathOf(frame);
      },
      depth: frame.depth,
      parent: frame.parent?.node,
      index: frame.index,
    });
    if (!isContainer(frame.node.type)) continue;
    const children = childrenOf(frame.node);
    if (!children) continue;
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ node: children[i] as PageNode, depth: frame.depth + 1, index: i, parent: frame });
    }
  }
}

const NOT_SERIALISABLE: ValidationIssue = { path: '', message: 'The page cannot be serialised' };

// Runs on the raw input before zod: depth and node count are bounded by the limits, so hostile
// input is refused after at most MAX_NODES + 1 frames. A cycle through children is reported like
// JSON.stringify would report it.
function checkStructure(input: object): ValidationIssue | undefined {
  const content = (input as { content?: unknown }).content;
  if (!Array.isArray(content)) return undefined;
  const stack: Frame[] = [];
  for (let i = content.length - 1; i >= 0; i--) stack.push({ node: content[i] as PageNode, depth: 1, index: i, parent: undefined });
  let count = 0;
  while (stack.length > 0) {
    const frame = stack.pop()!;
    if (++count > MAX_NODES) return { path: '', message: `Tree larger than ${MAX_NODES} nodes` };
    if (frame.depth > MAX_DEPTH) return { path: '', message: `Tree deeper than ${MAX_DEPTH} levels` };
    for (let f = frame.parent; f; f = f.parent) if (f.node === frame.node) return NOT_SERIALISABLE;
    const children = childrenOf(frame.node);
    if (!children) continue;
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ node: children[i] as PageNode, depth: frame.depth + 1, index: i, parent: frame });
    }
  }
  return undefined;
}

// `.min(1)` ids of the flat blocks stay as they were; the primitives and sections use the stricter NodeId.
const idOf = (type: BlockType) => ((BLOCK_TYPES as readonly string[]).includes(type) ? z.string().min(1) : NodeId);

function nodeVariant(type: BlockType, child: z.ZodType) {
  const props = blockDefinitions[type].schema as unknown as z.ZodObject;
  const extra = type === 'Stack' ? { id: idOf(type), children: z.array(child) } : { id: idOf(type) };
  return z.strictObject({ type: z.literal(type), props: props.extend(extra) });
}

const PageNodeSchema: z.ZodType<PageNode> = z.lazy(() => {
  // One props schema shared by the six section names, so the JSON Schema holds it once and references it.
  const sectionProps = SectionSchema.extend({ id: NodeId, children: z.array(PageNodeSchema) }).meta({ id: 'SectionProps' });
  const variants = [
    ...[...BLOCK_TYPES, ...PRIMITIVE_TYPES].map((type) => nodeVariant(type, PageNodeSchema)),
    ...SECTION_TYPES.map((type) => z.strictObject({ type: z.literal(type), props: sectionProps })),
  ];
  return z.discriminatedUnion('type', variants as unknown as [(typeof variants)[number], ...typeof variants]);
}) as unknown as z.ZodType<PageNode>;

export interface RootLimits {
  title?: number;
  description?: number;
}

/** The whole page as one zod schema (recursive through `Stack.props.children`); `limits` caps root title and description. */
export function createPageSchema(limits: RootLimits = {}) {
  const text = (max: number | undefined) => (max === undefined ? z.string() : z.string().max(max));
  return z.strictObject({
    content: z.array(PageNodeSchema),
    root: z.strictObject({
      props: z.strictObject({ title: text(limits.title).optional(), description: text(limits.description).optional() }),
    }),
  });
}

const PageSchema = createPageSchema();

// Puck gives "" for a cleared text field; for optional props that means "absent".
function dropEmptyOptional(value: unknown, schema: z.ZodType): unknown {
  let node: z.ZodType = schema;
  while (node instanceof z.ZodOptional) node = node.unwrap() as z.ZodType;
  if (node instanceof z.ZodArray && Array.isArray(value)) {
    return value.map((v) => dropEmptyOptional(v, node.element as z.ZodType));
  }
  if (node instanceof z.ZodObject && typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const shape = node.shape as Record<string, z.ZodType>;
    return Object.fromEntries(
      Object.entries(value).flatMap(([k, v]): [string, unknown][] => {
        const child = Object.hasOwn(shape, k) ? shape[k] : undefined;
        if (child && v === '' && child instanceof z.ZodOptional) return [];
        return [[k, child ? dropEmptyOptional(v, child) : v]];
      }),
    );
  }
  return value;
}

function normalizeNode(node: unknown): unknown {
  const b = node as { type?: unknown; props?: unknown };
  if (typeof b !== 'object' || b === null || typeof b.type !== 'string') return node;
  if (!Object.hasOwn(blockDefinitions, b.type)) return node;
  const def = (blockDefinitions as Record<string, { schema: z.ZodType }>)[b.type]!;
  const props = dropEmptyOptional(b.props, def.schema);
  if (isContainer(b.type) && typeof props === 'object' && props !== null && Array.isArray((props as { children?: unknown }).children)) {
    return { ...b, props: { ...props, children: (props as { children: unknown[] }).children.map(normalizeNode) } };
  }
  return { ...b, props };
}

function normalizePage(input: object): unknown {
  const page = input as { content?: unknown };
  if (!Array.isArray(page.content)) return input;
  return { ...page, content: page.content.map(normalizeNode) };
}

export function validatePage(input: unknown): ValidationResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, issues: [{ path: '', message: 'The page must be an object' }] };
  }

  const structure = checkStructure(input);
  if (structure) return { ok: false, issues: [structure] };

  let size: number;
  try {
    size = JSON.stringify(input).length;
  } catch {
    return { ok: false, issues: [NOT_SERIALISABLE] };
  }
  if (size > MAX_PAGE_BYTES) {
    return { ok: false, issues: [{ path: '', message: `The page is too large (over ${MAX_PAGE_BYTES} bytes)` }] };
  }

  const parsed = PageSchema.safeParse(normalizePage(input));
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }

  const data = parsed.data as PageData;
  const seen = new Set<string>();
  const issues: ValidationIssue[] = [];
  walkNodes(data.content, (node, info) => {
    const id = node.props.id;
    if (seen.has(id)) issues.push({ path: `${info.path}.props.id`, message: `Duplicate id "${id}"` });
    seen.add(id);
    const css = node.props.customCss;
    if (typeof css === 'string') {
      // Any issue invalidates the page, even when the parser kept valid sibling rules.
      for (const issue of parseCustomCss(css).issues) issues.push({ path: `${info.path}.props.customCss`, message: issue.message });
    }
  });
  if (issues.length > 0) return { ok: false, issues };

  return { ok: true, data };
}
