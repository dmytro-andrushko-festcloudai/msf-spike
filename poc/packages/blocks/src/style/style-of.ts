import { z } from 'zod';
import {
  AspectRatio,
  ColorValue,
  MediaUrl,
  NodeId,
  withMediaBase,
  SizeValue,
  SpacingValue,
  containerQuery,
  emitCustomCss,
  parseCustomCss,
  adaptiveKeysOf,
  alignProps,
  backgroundProps,
  blockDefinitions,
  lookProps,
  sizeProps,
  isHeaderScroll,
  LAYOUT_PARTS,
  type CssRule,
  type HeaderScroll,
  type PrimitiveType,
} from '@msf/block-schema';
import { hashOf } from './hash';
import styles from './layout.module.css';

export interface StyleAtom {
  href: string;
  css: string;
}

export interface StyleResult {
  className: string;
  atoms: StyleAtom[];
  custom?: StyleAtom;
}

export interface StyleOptions {
  editor?: boolean;
  /** Origin of the storefront, for an editor that lives on another origin and cannot reach `/media/...` itself. */
  mediaBase?: string;
  parentDirection?: never;
}

type Breakpoint = 'desktop' | 'tablet' | 'mobile';
const ORDER: readonly Breakpoint[] = ['desktop', 'tablet', 'mobile'];
const PREFIX: Record<Breakpoint, string> = { desktop: '', tablet: 't-', mobile: 'm-' };

type Values = Record<string, unknown>;

const Direction = z.enum(['row', 'column']);
const FIELDS: Record<string, z.ZodType> = {
  ...sizeProps,
  ...alignProps,
  padding: SpacingValue,
  margin: SpacingValue,
  direction: Direction,
  gap: SizeValue,
  columns: z.number().int().min(1).max(12),
  slidesPerView: z.number().int().min(1).max(6),
  thickness: SizeValue,
  lineColor: ColorValue,
  iconColor: ColorValue,
  iconSize: SizeValue,
  wrap: z.boolean(),
  color: ColorValue,
  align: z.enum(['start', 'center', 'end']),
  size: z.enum(['sm', 'md', 'lg']),
  fit: z.enum(['cover', 'contain']),
  aspectRatio: AspectRatio,
  ...lookProps,
  backgroundImage: MediaUrl,
  overlay: ColorValue,
};
const VARIANTS: Partial<Record<PrimitiveType, z.ZodType>> = {
  Text: z.enum(['h1', 'h2', 'h3', 'body', 'small']),
  Button: z.enum(['primary', 'secondary', 'outline']),
};

const OWN_KEYS: Record<PrimitiveType, readonly string[]> = {
  Stack: ['direction', 'gap', 'wrap'],
  Text: ['variant', 'color', 'align'],
  Button: ['variant', 'size'],
  Input: [],
  Image: ['fit', 'aspectRatio'],
  Grid: [],
  Divider: ['thickness', 'lineColor'],
  Badge: ['color'],
  Link: ['color'],
  Icon: ['iconColor'],
  Breadcrumbs: [],
  LanguageSwitcher: [],
  Form: ['direction', 'gap'],
  Select: [],
  Checkbox: [],
  Switcher: [],
  Accordion: [],
  Modal: [],
  Carousel: [],
  List: [],
  ProductList: [],
  Cart: [],
  Iframe: [],
  SiteHeader: [],
  SiteFooter: [],
};
const VISUAL_KEYS = [...Object.keys(lookProps), ...Object.keys(backgroundProps)];

const adaptiveKeysCache = new Map<PrimitiveType, readonly string[]>();
function adaptiveKeys(type: PrimitiveType): readonly string[] {
  let keys = adaptiveKeysCache.get(type);
  if (!keys) {
    keys = adaptiveKeysOf(blockDefinitions[type].schema as unknown as z.ZodObject);
    adaptiveKeysCache.set(type, keys);
  }
  return keys;
}

// What a hidden node returns to when a later breakpoint shows it again; the block CSS must agree.
const NATURAL_DISPLAY: Record<PrimitiveType, string> = {
  Stack: 'flex',
  Text: 'block',
  Button: 'inline-flex',
  Input: 'block',
  Image: 'block',
  Grid: 'grid',
  Divider: 'block',
  Badge: 'inline-flex',
  Link: 'inline',
  Icon: 'inline-block',
  Breadcrumbs: 'block',
  LanguageSwitcher: 'block',
  Form: 'flex',
  Select: 'block',
  Checkbox: 'block',
  Switcher: 'block',
  Accordion: 'block',
  Modal: 'block',
  Carousel: 'block',
  List: 'block',
  ProductList: 'block',
  Cart: 'block',
  Iframe: 'block',
  SiteHeader: 'block',
  SiteFooter: 'block',
};

const RESET: Record<string, string | undefined> = {
  width: 'auto',
  height: 'auto',
  opacity: '1',
  'outline-style': 'none',
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function validate(type: PrimitiveType, key: string, value: unknown): unknown {
  const schema = key === 'variant' ? VARIANTS[type] : FIELDS[key];
  const parsed = schema?.safeParse(value);
  return parsed?.success ? parsed.data : undefined;
}

function parseLayer(type: PrimitiveType, raw: unknown, keys: readonly string[]): Values {
  const out: Values = {};
  if (!isObject(raw)) return out;
  for (const key of keys) {
    if (!Object.hasOwn(raw, key)) continue;
    const value = validate(type, key, raw[key]);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function layers(type: PrimitiveType, props: unknown): Record<Breakpoint, Values> {
  const raw = isObject(props) ? props : {};
  const own = OWN_KEYS[type] ?? [];
  const keys = adaptiveKeys(type);
  const adaptive = isObject(raw.adaptive) ? raw.adaptive : {};

  const desktop = parseLayer(type, raw, [...keys, ...own, ...VISUAL_KEYS]);
  const tablet = { ...desktop, ...parseLayer(type, adaptive.tablet, keys) };
  const mobile = { ...tablet, ...parseLayer(type, adaptive.mobile, keys) };
  return { desktop, tablet, mobile };
}

export function effectiveProps(type: PrimitiveType, props: unknown): Record<Breakpoint, Values> {
  return layers(type, props);
}

function expandSpacing(value: string): [string, string, string, string] {
  const parts = value.split(' ');
  const [a = '0', b = a, c = a, d = b] = parts;
  return [a, b, c, d];
}

function declarations(type: PrimitiveType, eff: Values, editor: boolean, mediaBase: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  const str = (k: string) => (typeof eff[k] === 'string' ? (eff[k] as string) : undefined);

  const sizeOf = (mode: unknown, value: string | undefined) => (mode === 'fixed' ? value : undefined);
  const width = sizeOf(eff.widthMode, str('width'));
  const height = sizeOf(eff.heightMode, str('height'));
  if (width) out.set('width', width);
  if (height) out.set('height', height);
  for (const [key, prop] of [
    ['minWidth', 'min-width'],
    ['maxWidth', 'max-width'],
    ['minHeight', 'min-height'],
    ['maxHeight', 'max-height'],
  ] as const) {
    const v = str(key);
    if (v) out.set(prop, v);
  }

  for (const key of ['padding', 'margin'] as const) {
    const v = str(key);
    if (!v) continue;
    const [top, right, bottom, left] = expandSpacing(v);
    out.set(`${key}-top`, top);
    out.set(`${key}-right`, right);
    out.set(`${key}-bottom`, bottom);
    out.set(`${key}-left`, left);
  }

  if (eff.hidden === true) {
    if (editor) {
      out.set('opacity', '.4');
      out.set('outline-width', '1px');
      out.set('outline-style', 'dashed');
      out.set('outline-color', 'var(--puck-color-grey-07,#999)');
    } else {
      out.set('display', 'none');
    }
  }

  const gap = str('gap');
  if (gap && (type === 'Carousel' || type === 'ProductList')) out.set('--msf-gap', gap);
  else if (gap) {
    out.set('row-gap', gap);
    out.set('column-gap', gap);
  }
  if (typeof eff.slidesPerView === 'number') out.set('--msf-slides', String(eff.slidesPerView));
  if (typeof eff.columns === 'number' && type === 'ProductList') out.set('--msf-slides', String(eff.columns));
  else if (typeof eff.columns === 'number') out.set('grid-template-columns', `repeat(${eff.columns}, minmax(0, 1fr))`);
  if (typeof eff.wrap === 'boolean') out.set('flex-wrap', eff.wrap ? 'wrap' : 'nowrap');
  const textColor = str('color') ?? str('lineColor') ?? str('iconColor');
  if (textColor) out.set('color', textColor);
  if (str('thickness')) out.set('--msf-thickness', str('thickness')!);
  if (str('iconSize')) out.set('font-size', str('iconSize')!);
  if (str('align')) out.set('text-align', str('align')!);
  if (str('fit')) out.set('object-fit', str('fit')!);
  if (str('aspectRatio')) out.set('aspect-ratio', str('aspectRatio')!);
  if (str('bgColor')) out.set('background-color', str('bgColor')!);
  const stored = str('backgroundImage');
  if (stored) {
    const image = withMediaBase(stored, mediaBase);
    const overlay = str('overlay');
    out.set('background-image', overlay ? `linear-gradient(${overlay}, ${overlay}), url("${image}")` : `url("${image}")`);
    out.set('background-size', 'cover');
    out.set('background-position', 'center');
  }
  const border = str('borderColor');
  if (border) for (const side of ['top', 'right', 'bottom', 'left']) out.set(`border-${side}-color`, border);
  const radius = str('borderRadius');
  if (radius) for (const corner of ['top-left', 'top-right', 'bottom-right', 'bottom-left']) out.set(`border-${corner}-radius`, radius);

  return out;
}

function atomOf(bp: Breakpoint, prop: string, value: string, editor: boolean): StyleAtom {
  const href = hashOf([bp, prop, value]);
  // One class more than a block's own module CSS can have, so order against it never matters.
  // The canvas gets one more: Puck's hover tint is a `background` shorthand of the same weight on the same node, and the block's own fill must win.
  const selector = `.${href}`.repeat(ORDER.indexOf(bp) + 2 + (editor ? 1 : 0));
  const rule = `${selector}{${prop}:${value}}`;
  return { href, css: bp === 'desktop' ? rule : `${containerQuery(bp)}{${rule}}` };
}

const MAIN: Record<string, string> = { start: 'Start', center: 'Center', end: 'End', 'space-between': 'Between', stretch: 'Start' };
const CROSS: Record<string, string> = { start: 'Start', center: 'Center', end: 'End', stretch: 'Stretch', 'space-between': 'Start' };
const cap = (mode: unknown) => (mode === 'fill' ? 'Fill' : mode === 'fixed' ? 'Fixed' : 'Hug');

function customOf(type: PrimitiveType, props: unknown, editor: boolean): StyleAtom | undefined {
  if (!isObject(props) || typeof props.customCss !== 'string') return undefined;
  const id = props.id;
  if (typeof id !== 'string' || !NodeId.safeParse(id).success) return undefined;

  const parsed = parseCustomCss(props.customCss);
  let rules: CssRule[] = Array.isArray(parsed.rules) ? parsed.rules : [];
  if (props.id === LAYOUT_PARTS.header.id || type === 'SiteHeader') {
    // The same rule the page check applies: these two would break a header that stays on top or cut off its menu panel.
    rules = rules
      .map((rule) => ({ ...rule, declarations: rule.declarations.filter((d) => d.prop !== 'position' && !(d.prop.startsWith('overflow') && d.value.trim().toLowerCase() !== 'visible')) }))
      .filter((rule) => rule.declarations.length > 0);
  }
  if (editor) {
    // Puck's overlays rely on the node's own display, position and transform.
    rules = rules
      .map((rule) =>
        rule.selector === '&'
          ? { ...rule, declarations: rule.declarations.filter((d) => !['display', 'position', 'transform'].includes(d.prop)) }
          : rule,
      )
      .filter((rule) => rule.declarations.length > 0);
  }
  const css = emitCustomCss(rules, id);
  if (!css) return undefined;
  return { href: `b-${id}-${hashOf([css]).slice(2)}`, css };
}

/** How the header zone behaves on scroll. Absent or unknown is `static`, so a site that exists does not start to stick; the editor canvas never sticks or hides. */
export function headerScrollOf(props: unknown, editor = false): HeaderScroll {
  if (editor || !isObject(props) || props.id !== LAYOUT_PARTS.header.id) return 'static';
  return isHeaderScroll(props.headerScroll) ? props.headerScroll : 'static';
}

export function styleOf(type: PrimitiveType, props: unknown, opts: StyleOptions = {}): StyleResult {
  const editor = opts.editor === true;
  const eff = layers(type, props);
  const classNames: string[] = [];
  const add = (key: string) => {
    const name = styles[key];
    if (name) classNames.push(name);
  };

  for (const bp of ORDER) {
    const p = PREFIX[bp];
    if (type === 'Stack') add(`${p}${eff[bp].direction === 'row' ? 'row' : 'col'}`);
    add(`${p}w${cap(eff[bp].widthMode)}`);
    add(`${p}h${cap(eff[bp].heightMode)}`);
  }

  if (type === 'Stack') {
    let previous = '';
    for (const bp of ORDER) {
      const e = eff[bp];
      const row = e.direction === 'row';
      const mainValue = (row ? e.horizontalAlign : e.verticalAlign) ?? 'start';
      const crossValue = (row ? e.verticalAlign : e.horizontalAlign) ?? 'start';
      const main = `align${MAIN[mainValue as string]}`;
      const cross = `cross${CROSS[crossValue as string]}`;
      const key = `${main} ${cross}`;
      if (key !== previous) {
        add(`${PREFIX[bp]}${main}`);
        add(`${PREFIX[bp]}${cross}`);
        previous = key;
      }
    }
  }

  const atoms: StyleAtom[] = [];
  const seen = new Set<string>();
  let prev: Map<string, string> | undefined;
  for (const bp of ORDER) {
    const current = declarations(type, eff[bp], editor, opts.mediaBase);
    const emit = (prop: string, value: string) => {
      const atom = atomOf(bp, prop, value, editor);
      if (seen.has(atom.href)) return;
      seen.add(atom.href);
      atoms.push(atom);
      classNames.push(atom.href);
    };
    for (const [prop, value] of current) {
      if (prev?.get(prop) !== value) emit(prop, value);
    }
    if (prev) {
      for (const prop of prev.keys()) {
        if (current.has(prop)) continue;
        const reset = prop === 'display' ? NATURAL_DISPLAY[type] : RESET[prop];
        if (reset) emit(prop, reset);
      }
    }
    prev = current;
  }

  if (type === 'Stack') {
    const scroll = headerScrollOf(props, editor);
    if (scroll !== 'static') add('headerSticky');
    if (scroll === 'autoHide') add('headerAutoHide');
  }

  if (eff.desktop.borderColor) add('bordered');

  const custom = customOf(type, props, editor);
  if (custom && isObject(props)) classNames.push(`b-${props.id as string}`);

  return { className: classNames.join(' '), atoms, ...(custom ? { custom } : {}) };
}
