import { compile, type Element } from 'stylis';
import { MAX_CUSTOM_CSS, NodeId } from './layout';

export const ALLOWED_TAGS = ['p', 'a', 'img', 'h1', 'h2', 'h3', 'span'] as const;
export type AllowedTag = (typeof ALLOWED_TAGS)[number];
export type CssSelector = '&' | '&:hover' | '&:focus-visible' | '&:active' | '& > *' | `& ${AllowedTag}`;
export type CssBreakpoint = 'desktop' | 'tablet' | 'mobile';

export interface CssDeclaration {
  prop: string;
  value: string;
}

export interface CssRule {
  selector: CssSelector;
  at: CssBreakpoint;
  declarations: CssDeclaration[];
}

export interface CustomCssIssue {
  message: string;
}

export interface ParsedCustomCss {
  rules: CssRule[];
  issues: CustomCssIssue[];
}

/** The one source of the breakpoints: block CSS and generated rules query the `msf` container, not the viewport. */
export const BREAKPOINTS = {
  container: 'msf',
  tablet: 1024,
  mobile: 640,
} as const;

export const containerQuery = (at: 'tablet' | 'mobile') => `@container ${BREAKPOINTS.container} (max-width: ${BREAKPOINTS[at]}px)`;

const BREAKPOINT_NAMES: ReadonlySet<string> = new Set<CssBreakpoint>(['desktop', 'tablet', 'mobile']);

const SELECTORS: ReadonlySet<string> = new Set<CssSelector>([
  '&',
  '&:hover',
  '&:focus-visible',
  '&:active',
  '& > *',
  ...ALLOWED_TAGS.map((tag): CssSelector => `& ${tag}`),
]);

const KEYWORDS: Record<string, readonly string[]> = {
  display: ['block', 'inline-block', 'flex', 'inline-flex', 'grid', 'none'],
  position: ['relative', 'absolute', 'sticky'],
  'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
  'flex-wrap': ['nowrap', 'wrap', 'wrap-reverse'],
  'justify-content': ['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly', 'start', 'end', 'stretch'],
  'align-items': ['flex-start', 'flex-end', 'center', 'stretch', 'baseline', 'start', 'end'],
  'align-self': ['auto', 'flex-start', 'flex-end', 'center', 'stretch', 'baseline', 'start', 'end'],
  'align-content': ['flex-start', 'flex-end', 'center', 'stretch', 'space-between', 'space-around', 'space-evenly', 'start', 'end'],
  'font-style': ['normal', 'italic'],
  'text-align': ['left', 'center', 'right', 'justify', 'start', 'end'],
  'text-transform': ['none', 'uppercase', 'lowercase', 'capitalize'],
  overflow: ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  'overflow-x': ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  'overflow-y': ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  cursor: ['auto', 'default', 'pointer', 'text', 'move', 'not-allowed', 'grab', 'grabbing', 'help', 'wait', 'crosshair'],
  'object-fit': ['fill', 'contain', 'cover', 'none', 'scale-down'],
};

const PATTERNS: Record<string, RegExp> = {
  'z-index': /^(?:[0-9]|10)$/,
  opacity: /^(?:0|1|0?\.\d{1,3}|1\.0{1,3}|\d{1,3}%)$/,
  'font-weight': /^(?:normal|bold|bolder|lighter|[1-9]00|1000)$/,
  'flex-grow': /^\d{1,3}(?:\.\d{1,3})?$/,
  'flex-shrink': /^\d{1,3}(?:\.\d{1,3})?$/,
};

const FREE_PROPERTIES = [
  'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'flex', 'flex-basis', 'gap', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows', 'grid-column', 'grid-row',
  'font-size', 'line-height', 'letter-spacing', 'text-decoration',
  'color', 'background-color', 'background-image',
  'border', 'border-top', 'border-right', 'border-bottom', 'border-left',
  'border-color', 'border-width', 'border-style', 'border-radius',
  'box-shadow', 'transform', 'transition',
  'top', 'right', 'bottom', 'left', 'aspect-ratio',
];

export const ALLOWED_PROPERTIES: ReadonlySet<string> = new Set([
  ...FREE_PROPERTIES,
  ...Object.keys(KEYWORDS),
  ...Object.keys(PATTERNS),
]);

const FUNCTIONS: ReadonlySet<string> = new Set([
  'rgb', 'rgba', 'hsl', 'hsla', 'calc', 'min', 'max', 'clamp', 'var',
  'linear-gradient', 'radial-gradient',
  'translate', 'translatex', 'translatey', 'translatez', 'translate3d',
  'scale', 'scalex', 'scaley', 'scale3d',
  'rotate', 'rotatex', 'rotatey', 'rotatez', 'skew', 'skewx', 'skewy',
  'cubic-bezier', 'steps', 'repeat', 'minmax', 'fit-content',
]);

const BLOCKED_TOKENS: readonly (readonly [string, RegExp])[] = [
  ['url(', /url\s*\(/],
  ['expression', /expression/],
  ['javascript:', /javascript/],
];

const SPLIT_CHECKS: readonly (readonly [string, RegExp])[] = [
  ['url(', /url\s*\(/],
  ['expression(', /expression\s*\(/],
  ['javascript:', /javascript\s*:/],
];

const MAX_VALUE = 200;
const MAX_BLOCK_DEPTH = 2;
const VALUE_CHARS = /^[#a-z0-9.%,()\-\s/]*$/;
const VALID_VAR = /var\(--(?:color|space|radius)-[a-z0-9][a-z0-9-]{0,39}\)/g;

const snip = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);
const hex = (code: number) => `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;

type Checked = { value: string } | { error: string };

function topLevelSplit(v: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '(') depth++;
    else if (v[i] === ')') depth--;
    else if (v[i] === ',' && depth === 0) {
      parts.push(v.slice(from, i).trim());
      from = i + 1;
    }
  }
  parts.push(v.slice(from).trim());
  return parts;
}

function isGradient(segment: string): boolean {
  if (!/^(?:linear|radial)-gradient\(/.test(segment)) return false;
  let depth = 0;
  for (let i = 0; i < segment.length; i++) {
    if (segment[i] === '(') depth++;
    else if (segment[i] === ')' && --depth === 0) return i === segment.length - 1;
  }
  return false;
}

function checkValue(prop: string, raw: unknown): Checked {
  if (typeof raw !== 'string') return { error: `Value of "${prop}" is not a string` };
  const v = raw.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!v) return { error: `Empty value for "${prop}"` };
  if (v.length > MAX_VALUE) return { error: `Value of "${prop}" is longer than ${MAX_VALUE} characters` };
  for (const [name, re] of BLOCKED_TOKENS) {
    if (re.test(v)) return { error: `"${name}" is not allowed in the value of "${prop}"` };
  }
  const bad = [...v].find((c) => !VALUE_CHARS.test(c));
  if (bad !== undefined) return { error: `Character "${bad}" is not allowed in the value of "${prop}"` };
  if (v.includes('import')) return { error: `"import" is not allowed in the value of "${prop}"` };
  for (const m of v.matchAll(/([a-z][a-z0-9-]*)\s*\(/g)) {
    if (!FUNCTIONS.has(m[1]!)) return { error: `Function "${m[1]}(" is not allowed in "${prop}"` };
  }
  if (v.replace(VALID_VAR, '').includes('var(')) {
    return { error: `Only theme variables (colour, space, radius) are allowed, found "${snip(v)}" in "${prop}"` };
  }
  let depth = 0;
  let maxDepth = 0;
  for (const c of v) {
    if (c === '(') maxDepth = Math.max(maxDepth, ++depth);
    else if (c === ')' && --depth < 0) break;
  }
  if (depth !== 0 || maxDepth > 4) return { error: `Parentheses in the value of "${prop}" are unbalanced or nested too deeply` };

  const reject = { error: `Value "${snip(v)}" is not allowed for "${prop}"` };
  const keywords = KEYWORDS[prop];
  if (keywords) return keywords.includes(v) ? { value: v } : reject;
  const pattern = PATTERNS[prop];
  if (pattern) return pattern.test(v) ? { value: v } : reject;
  if (prop === 'background-image') {
    const parts = topLevelSplit(v);
    return parts.every((p) => p === 'none' || isGradient(p)) && (parts.length === 1 || !parts.includes('none'))
      ? { value: v }
      : reject;
  }
  return { value: v };
}

function stripComments(text: string): { spaced: string; joined: string } | { error: string } {
  let spaced = '';
  let joined = '';
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('/*', i);
    if (open === -1) {
      spaced += text.slice(i);
      joined += text.slice(i);
      break;
    }
    const close = text.indexOf('*/', open + 2);
    if (close === -1) return { error: 'Unclosed comment "/*"' };
    spaced += `${text.slice(i, open)} `;
    joined += text.slice(i, open);
    i = close + 2;
  }
  return { spaced, joined };
}

function lexicalIssues(spaced: string): string[] {
  const seen = new Set<string>();
  const issues: string[] = [];
  const report = (key: string, message: string) => {
    if (seen.has(key) || issues.length >= 5) return;
    seen.add(key);
    issues.push(message);
  };
  for (const c of spaced) {
    const code = c.codePointAt(0)!;
    if (c === '\\') report(c, 'Backslash "\\" is not allowed');
    else if (c === '<') report(c, 'Character "<" is not allowed');
    else if (c === '"' || c === "'") report(c, `Quote ${c} is not allowed`);
    else if (c !== '\t' && c !== '\n' && c !== '\r' && (code < 0x20 || code > 0x7e)) {
      report(c, `Character ${hex(code)} is not allowed`);
    }
  }
  return issues;
}

interface Structure {
  issues: string[];
  fatal: boolean;
  decls: number;
  blocks: number;
}

function scanStructure(text: string): Structure {
  const out: Structure = { issues: [], fatal: false, decls: 0, blocks: 0 };
  const stack: ('at' | 'rule')[] = [];
  let seg = '';

  const fail = (message: string) => {
    out.issues.push(message);
    out.fatal = true;
  };
  const flush = () => {
    const s = seg.trim();
    seg = '';
    if (!s) return;
    if (s.includes('@')) fail(`At-rule "${snip(s)}" is not supported`);
    else if (!/^-{0,2}[a-zA-Z][a-zA-Z0-9-]*\s*:\s*\S/.test(s)) out.issues.push(`Invalid declaration "${snip(s)}"`);
    else out.decls++;
  };

  for (const ch of text) {
    if (out.fatal) break;
    if (ch === '{') {
      const prelude = seg.trim();
      seg = '';
      const isAt = prelude.startsWith('@');
      if (prelude.includes('@') && prelude !== '@tablet' && prelude !== '@mobile') {
        fail(`At-rule "${snip(prelude)}" is not supported, only @tablet and @mobile are allowed`);
      } else if (isAt && stack.length > 0) {
        fail(`Nested "${prelude}" is not supported`);
      } else if (!isAt && stack[stack.length - 1] === 'rule') {
        fail(`Nested rule "${snip(prelude)}" is not supported`);
      } else if (!prelude) {
        fail('Rule without a selector before "{"');
      } else if (stack.length >= MAX_BLOCK_DEPTH) {
        fail('Too many nested "{" blocks');
      } else {
        stack.push(isAt ? 'at' : 'rule');
        out.blocks++;
      }
    } else if (ch === '}') {
      if (stack.length === 0) fail('Extra "}" without a matching "{"');
      else {
        flush();
        stack.pop();
      }
    } else if (ch === ';') flush();
    else seg += ch;
  }
  if (!out.fatal) {
    if (stack.length > 0) fail('Unclosed "{": missing "}"');
    else flush();
  }
  return out;
}

function countNodes(nodes: Element[]): { decls: number; blocks: number; unknown: number } {
  const total = { decls: 0, blocks: 0, unknown: 0 };
  for (const node of nodes) {
    if (node.type === 'decl') total.decls++;
    else if (node.type === 'rule' || node.type === '@media') {
      total.blocks++;
      if (Array.isArray(node.children)) {
        const inner = countNodes(node.children);
        total.decls += inner.decls;
        total.blocks += inner.blocks;
        total.unknown += inner.unknown;
      }
    } else total.unknown++;
  }
  return total;
}

function normaliseSelector(value: string): string {
  return value.replace(/\f/g, '').replace(/\s+/g, ' ').trim();
}

function selectorIssue(selector: string): string {
  return selector.includes(',')
    ? `Comma-separated selector lists are not allowed: "${snip(selector)}"`
    : `Selector "${snip(selector)}" is not allowed`;
}

export function parseCustomCss(text: string): ParsedCustomCss {
  if (typeof text !== 'string' || text === '') return { rules: [], issues: [] };
  const rejected = (...messages: string[]): ParsedCustomCss => ({
    rules: [],
    issues: messages.map((message) => ({ message })),
  });

  if (text.length > MAX_CUSTOM_CSS) return rejected(`customCss is longer than ${MAX_CUSTOM_CSS} characters`);

  const stripped = stripComments(text);
  if ('error' in stripped) return rejected(stripped.error);
  const { spaced, joined } = stripped;

  const lexical = lexicalIssues(spaced);

  // `ur/**/l(` is not a url token for a browser, but never rely on that.
  const lowerSpaced = spaced.toLowerCase();
  const lowerJoined = joined.toLowerCase();
  for (const [name, re] of SPLIT_CHECKS) {
    if (re.test(lowerJoined) && !re.test(lowerSpaced)) return rejected(`"${name}" is not allowed (split by a comment)`);
  }

  const structure = scanStructure(spaced);
  if (lexical.length > 0 || structure.fatal) return rejected(...lexical, ...structure.issues);
  const issues: string[] = [...structure.issues];

  let ast: Element[];
  try {
    ast = compile(spaced.replace(/@(tablet|mobile)(?=\s*\{)/g, '@media $1'));
  } catch {
    return rejected('Could not parse the CSS');
  }
  const counted = countNodes(ast);
  if (counted.unknown > 0 || counted.decls !== structure.decls || counted.blocks !== structure.blocks) {
    return rejected('Could not parse the CSS completely: check the braces, colons and semicolons');
  }

  const rules = new Map<string, { selector: CssSelector; at: CssBreakpoint; declarations: Map<string, string> }>();
  const target = (at: CssBreakpoint, selector: CssSelector) => {
    const key = `${at}|${selector}`;
    let rule = rules.get(key);
    if (!rule) rules.set(key, (rule = { selector, at, declarations: new Map() }));
    return rule.declarations;
  };

  const addDecl = (node: Element, into: Map<string, string>) => {
    const prop = String(node.props).trim().toLowerCase();
    if (!ALLOWED_PROPERTIES.has(prop)) {
      issues.push(`Property "${snip(prop)}" is not allowed`);
      return false;
    }
    const checked = checkValue(prop, node.children);
    if ('error' in checked) {
      issues.push(checked.error);
      return false;
    }
    into.set(prop, checked.value);
    return true;
  };

  const walk = (nodes: Element[], at: CssBreakpoint) => {
    for (const node of nodes) {
      if (node.type === 'decl') {
        addDecl(node, target(at, '&'));
        if (target(at, '&').size === 0) rules.delete(`${at}|&`);
      } else if (node.type === 'rule') {
        const selector = normaliseSelector(node.value).replace(/^&>\*$/, '& > *');
        const children = Array.isArray(node.children) ? node.children : [];
        if (!SELECTORS.has(selector)) issues.push(selectorIssue(selector));
        else if (children.length === 0) issues.push(`Empty rule "${selector}"`);
        else {
          const into = target(at, selector as CssSelector);
          for (const child of children) if (child.type === 'decl') addDecl(child, into);
          if (into.size === 0) rules.delete(`${at}|${selector}`);
        }
      } else if (node.type === '@media') {
        const name = String(node.props);
        const children = Array.isArray(node.children) ? node.children : [];
        if ((name !== 'tablet' && name !== 'mobile') || at !== 'desktop') issues.push(`At-rule "@media ${snip(name)}" is not supported`);
        else if (children.length === 0) issues.push(`Empty block "@${name}"`);
        else walk(children, name as CssBreakpoint);
      }
    }
  };
  walk(ast, 'desktop');

  return {
    rules: [...rules.values()].map((r) => ({
      selector: r.selector,
      at: r.at,
      declarations: [...r.declarations].map(([prop, value]) => ({ prop, value })),
    })),
    issues: issues.map((message) => ({ message })),
  };
}

export function emitCustomCss(rules: CssRule[], nodeId: string): string {
  if (!NodeId.safeParse(nodeId).success) return '';
  const prefix = `.b-${nodeId}`.repeat(5);
  const byBreakpoint: Record<CssBreakpoint, string[]> = { desktop: [], tablet: [], mobile: [] };

  for (const rule of Array.isArray(rules) ? rules : []) {
    if (!rule || !SELECTORS.has(rule.selector) || !BREAKPOINT_NAMES.has(rule.at)) continue;
    const declarations: string[] = [];
    for (const d of Array.isArray(rule.declarations) ? rule.declarations : []) {
      if (!d || typeof d.prop !== 'string' || !ALLOWED_PROPERTIES.has(d.prop)) continue;
      const checked = checkValue(d.prop, d.value);
      if ('value' in checked) declarations.push(`${d.prop}:${checked.value}`);
    }
    if (declarations.length > 0) {
      byBreakpoint[rule.at].push(`${prefix}${rule.selector.slice(1)}{${declarations.join(';')}}`);
    }
  }

  let css = byBreakpoint.desktop.join('');
  for (const at of ['tablet', 'mobile'] as const) {
    if (byBreakpoint[at].length > 0) css += `${containerQuery(at)}{${byBreakpoint[at].join('')}}`;
  }
  return css;
}
