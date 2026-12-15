import { z } from 'zod';
import { BLOCK_TYPES, blockDefinitions, type BlockType } from './blocks';
import { parseCustomCss } from './custom-css';
import { MAX_DEPTH, MAX_NODES, NodeId } from './layout';
import { PRIMITIVE_TYPES } from './primitives';
import { SECTION_TYPES, SectionSchema } from './sections';
import { validateTree } from './tree-rules';

export const MAX_PAGE_BYTES = 200_000;

const isContainer = (type: unknown) =>
  type === 'Stack' || type === 'Grid' || type === 'Modal' || type === 'Carousel' || type === 'List' || type === 'ProductSection' || (SECTION_TYPES as readonly unknown[]).includes(type);

/** The props of a container that hold other blocks. */
export const slotsOf = (type: unknown): readonly string[] => (type === 'ProductSection' ? ['media', 'children'] : ['children']);

export interface PageNode {
  type: BlockType;
  props: { id: string } & Record<string, unknown>;
}

export interface PageData {
  content: PageNode[];
  root: { props: { title?: string; seoTitle?: string; description?: string; hideHeader?: boolean; hideFooter?: boolean } };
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
  /** The parent's prop holding the node. */
  slot?: string;
}

function pathOf(frame: Frame): string {
  const parts: string[] = [];
  for (let f: Frame | undefined = frame; f; f = f.parent) {
    parts.push(String(f.index));
    parts.push(f.parent ? `props.${f.slot}` : 'content');
  }
  return parts.reverse().join('.');
}

interface Child {
  node: unknown;
  slot: string;
  index: number;
}

function childrenOf(node: unknown): Child[] {
  if (typeof node !== 'object' || node === null) return [];
  const { type, props } = node as { type?: unknown; props?: unknown };
  if (typeof props !== 'object' || props === null) return [];
  return slotsOf(type).flatMap((slot) => {
    const list = (props as Record<string, unknown>)[slot];
    return Array.isArray(list) ? list.map((child: unknown, index) => ({ node: child, slot, index })) : [];
  });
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
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i]!;
      stack.push({ node: child.node as PageNode, depth: frame.depth + 1, index: child.index, slot: child.slot, parent: frame });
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
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i]!;
      stack.push({ node: child.node as PageNode, depth: frame.depth + 1, index: child.index, slot: child.slot, parent: frame });
    }
  }
  return undefined;
}

// `.min(1)` ids of the flat blocks stay as they were; the primitives and sections use the stricter NodeId.
const idOf = (type: BlockType) => ((BLOCK_TYPES as readonly string[]).includes(type) ? z.string().min(1) : NodeId);

function nodeVariant(type: BlockType, child: z.ZodType) {
  const props = blockDefinitions[type].schema as unknown as z.ZodObject;
  const slots = isContainer(type) ? Object.fromEntries(slotsOf(type).map((slot) => [slot, z.array(child)])) : {};
  const extra = { id: idOf(type), ...slots };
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
      props: z.strictObject({
        title: text(limits.title).optional(),
        /** What search results show in place of `title`. */
        seoTitle: text(limits.title).optional(),
        description: text(limits.description).optional(),
        hideHeader: z.boolean().optional(),
        hideFooter: z.boolean().optional(),
      }),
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
  if (isContainer(b.type) && typeof props === 'object' && props !== null) {
    const next = { ...(props as Record<string, unknown>) };
    for (const slot of slotsOf(b.type)) if (Array.isArray(next[slot])) next[slot] = (next[slot] as unknown[]).map(normalizeNode);
    return { ...b, props: next };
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
  // Shown is the default, so a page that says so equals one that says nothing
  for (const flag of ['hideHeader', 'hideFooter'] as const) if (!data.root.props[flag]) delete data.root.props[flag];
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
  issues.push(...validateTree(data.content));
  if (issues.length > 0) return { ok: false, issues };

  return { ok: true, data };
}

/** The blocks a visitor sees: a page may hide the site's header or footer. */
export function visibleContent(data: PageData): PageData {
  const { hideHeader, hideFooter } = data.root.props;
  if (!hideHeader && !hideFooter) return data;
  return { ...data, content: data.content.filter((node) => !(hideHeader && node.type === 'Header') && !(hideFooter && node.type === 'Footer')) };
}
