import type { ComponentType, ReactNode } from 'react';
import {
  CLICK_KEYS,
  LAYOUT_PARTS,
  MAX_CUSTOM_CSS,
  PRIMITIVE_TYPES,
  blockDefinitions,
  backgroundProps,
  lookProps,
  parseCustomCss,
  type BlockType,
} from '@msf/block-schema';
import type { z } from 'zod';
import type { Device } from './device';
import { humanMessage } from './messages';
import { isAdaptiveKey, overridesAt, readAt, writeAt } from './write-at';
import styles from './style-fields.module.css';

type Props = Record<string, unknown>;

export const TABS = ['properties', 'styles'] as const;
export type Tab = (typeof TABS)[number];

export const GROUP_TITLES = {
  properties: 'General',
  size: 'Size',
  align: 'Alignment',
  spacing: 'Spacing',
  look: 'Look',
  extra: 'Advanced',
} as const;

export const FIELD_LABELS: Record<string, string> = {
  as: 'Tag',
  direction: 'Direction',
  columns: 'Columns',
  orientation: 'Direction',
  items: 'Items',
  url: 'Embed link',
  title: 'Description for screen readers',
  separator: 'Separator',
  collapseAfter: 'Fold long trails after',
  thickness: 'Thickness',
  lineColor: 'Line colour',
  icon: 'Icon',
  iconSize: 'Icon size',
  iconColor: 'Icon colour',
  dot: 'Dot',
  gap: 'Gap',
  wrap: 'Wrap',
  headerScroll: 'When scrolling',
  textColor: 'Text colour',
  afterScroll: 'After scrolling',
  fadeColor: 'Fade colour',
  logoSrc: 'Logo',
  logoAlt: 'Logo description',
  logoHeight: 'Logo height',
  showCart: 'Show cart',
  showLanguageSwitcher: 'Show language switcher',
  cta: 'Button',
  about: 'About',
  social: 'Social links',
  copyright: 'Copyright line',
  showContacts: 'Show contacts',
  text: 'Text',
  variant: 'Variant',
  color: 'Text colour',
  align: 'Text alignment',
  label: 'Label',
  href: 'Link',
  size: 'Size',
  type: 'Kind of field',
  name: 'Field name',
  options: 'Options',
  allowMultiple: 'Several open at once',
  openItem: 'Open at the start',
  multiline: 'Multi-line',
  rows: 'Rows',
  min: 'Smallest',
  max: 'Largest',
  step: 'Step',
  stepper: 'Number buttons',
  defaultValue: 'Picked at the start',
  appearance: 'Look',
  slidesPerView: 'Slides on screen',
  pageSize: 'Items per page',
  view: 'What it shows',
  search: 'Search box',
  sort: 'Sort menu',
  loadMore: 'Show more button',
  showSummary: 'Show how many',
  layout: 'Layout',
  pagination: 'Page buttons',
  emptyText: 'Text when empty',
  arrows: 'Arrows',
  dots: 'Dots',
  closeOnBackdrop: 'Close when clicking outside',
  openAtStart: 'Open when the page loads',
  linkLabel: 'Link text',
  newTab: 'Open in a new tab',
  defaultChecked: 'Ticked at the start',
  placeholder: 'Placeholder',
  required: 'Required',
  src: 'Image',
  backgroundImage: 'Background image',
  overlay: 'Overlay colour',
  alt: 'Alternative text',
  source: 'Product data',
  fit: 'Fit',
  aspectRatio: 'Aspect ratio',
  widthMode: 'Width (mode)',
  heightMode: 'Height (mode)',
  width: 'Width',
  height: 'Height',
  minWidth: 'Min width',
  maxWidth: 'Max width',
  minHeight: 'Min height',
  maxHeight: 'Max height',
  horizontalAlign: 'Horizontal',
  verticalAlign: 'Vertical',
  padding: 'Padding',
  margin: 'Margin',
  bgColor: 'Background colour',
  borderColor: 'Border colour',
  borderRadius: 'Border radius',
  hidden: 'Hide',
  customCss: 'Custom CSS',
  displayName: 'Name',
  ariaLabel: 'Description for screen readers',
  onClick: 'On click',
  successMessage: 'Message after sending',
  errorMessage: 'Message if sending fails',
  redirectTo: 'After sending go to (empty shows the message)',
};

// Fields whose plain name differs from the one other blocks use; the nested fields of a list read the same way.
export const BLOCK_FIELD_LABELS: Partial<Record<BlockType, Record<string, string>>> = {
  SiteHeader: { items: 'Menu', href: 'Page or address', cta: 'Button', overlay: 'Header over the first section', textColor: 'Text colour', afterScroll: 'After scrolling', fadeColor: 'Fade colour' },
  SiteFooter: { columns: 'Columns', title: 'Title', links: 'Links', href: 'Page or address', icon: 'Social network' },
};

export const labelOf = (type: BlockType, key: string): string => BLOCK_FIELD_LABELS[type]?.[key] ?? FIELD_LABELS[key] ?? key;

export const HEADER_SCROLL_HINT = 'Hides on scroll down: the header goes away when the visitor scrolls down and comes back when they scroll up. The editor canvas always shows the header in place; see the effect in preview or on the published site.';
/** What a switch of the ready header says when it has nothing to show yet. */
export const FIELD_HINTS: Record<string, string> = {
  showCart: 'Add products to show the cart',
  showLanguageSwitcher: 'Add a second language to show this',
  textColor: 'Light text is for dark pictures',
};
/** Hints that belong to one block's field, where the same key means something else on another block. */
export const BLOCK_FIELD_HINTS: Partial<Record<BlockType, Record<string, string>>> = {
  SiteHeader: { overlay: 'Works best when the first section has a dark picture. Add some top space to that section so its text is not hidden under the menu.', 'afterScroll=transparent': 'The menu stays readable only on a dark picture.', 'afterScroll=fade': 'A soft gradient behind the menu keeps it readable over any content.' },
};
export const CUSTOM_CSS_HINT = 'Only for fine-tuning; prefer the settings above';

export const SCOPE_LABELS = { all: 'all devices', tablet: 'tablet', mobile: 'mobile' } as const;

// What a block does when the prop is absent and the schema has no default for it (styleOf and the layout classes).
const EFFECTIVE_DEFAULTS: Props = { widthMode: 'hug', heightMode: 'hug', wrap: false, hidden: false };
// Radios cannot show an empty choice, so a set value needs its own way back to the default.
const RESETTABLE_AT_DESKTOP = new Set(['widthMode', 'heightMode', 'wrap', 'hidden']);

export type GroupId = keyof typeof GROUP_TITLES;

export interface StyleGroupDef {
  id: GroupId;
  tab: Tab;
  title: string;
  keys: string[];
  labels?: Record<string, string>;
  hints?: Record<string, string>;
}

// Width and Height are one choice each (Fill, Hug or Fixed); the number only matters, and is only shown, for Fixed.
export const SIZE_MODES = [
  { value: 'fill', label: 'Fill' },
  { value: 'hug', label: 'Hug' },
  { value: 'fixed', label: 'Fixed' },
] as const;
export const SIZE_AXES = [
  { label: 'Width', mode: 'widthMode', value: 'width', limits: ['minWidth', 'maxWidth'] },
  { label: 'Height', mode: 'heightMode', value: 'height', limits: ['minHeight', 'maxHeight'] },
] as const;
export const LIMIT_KEYS: readonly string[] = SIZE_AXES.flatMap((axis) => axis.limits);
const LIMIT_LABELS: Record<string, string> = { minWidth: 'Min width', maxWidth: 'Max width', minHeight: 'Min height', maxHeight: 'Max height' };

const SIZE_KEYS = ['widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight'];
const ALIGN_KEYS = ['horizontalAlign', 'verticalAlign'];
const SPACING_KEYS = ['padding', 'margin'];
const LOOK_KEYS = [...Object.keys(lookProps), ...Object.keys(backgroundProps), 'hidden'];
// Set by the media picker, never typed.
const INTERNAL_KEYS: ReadonlySet<string> = new Set(['mediaId']);
const EXTRA_KEYS = ['customCss', 'displayName'];
// A field name is plumbing for the form, so it sits under Advanced with the other settings most people never touch.
const PLUMBING_KEYS = ['name'];
// The On click choice writes these; the panel never shows them as fields of their own.
const CLICK_FIELDS: ReadonlySet<string> = new Set(CLICK_KEYS);
const SHARED = new Set([...SIZE_KEYS, ...ALIGN_KEYS, ...SPACING_KEYS, ...LOOK_KEYS, ...EXTRA_KEYS, ...PLUMBING_KEYS, ...INTERNAL_KEYS, 'adaptive', 'children']);

// `overlay` is the picture overlay colour on containers, but on the ready header it is the choice of lying over the first section: an own field, never per device.
const ownKeyOf = (type: BlockType, key: string) => type === 'SiteHeader' && key === 'overlay';

const shapeOf = (type: BlockType): Record<string, z.ZodType> => (blockDefinitions[type].schema as unknown as { shape: Record<string, z.ZodType> }).shape;

/** The right-panel sections for a block, as Meta4's layout sections: own fields, size, alignment (containers only), spacing, look, extra. */
export function styleGroupsOf(type: BlockType): StyleGroupDef[] {
  const shape = shapeOf(type);
  const clickable = 'action' in shape;
  // A form is told apart by its name in the list of messages, so the name is asked for first and not hidden under Advanced.
  const named = type === 'Form';
  const own = [...(named ? ['displayName'] : []), ...Object.keys(shape).filter((k) => (ownKeyOf(type, k) || !SHARED.has(k)) && !(clickable && CLICK_FIELDS.has(k)))];
  const groups: [GroupId, string[]][] = [
    ['properties', clickable ? [...own, 'onClick'] : own],
    ['size', SIZE_KEYS],
    ['align', ALIGN_KEYS.every((k) => k in shape) ? ALIGN_KEYS : []],
    ['spacing', SPACING_KEYS],
    ['look', LOOK_KEYS.filter((k) => k in shape && !ownKeyOf(type, k))],
    ['extra', [...EXTRA_KEYS.filter((k) => !(named && k === 'displayName')), ...PLUMBING_KEYS.filter((k) => k in shape)]],
  ];
  return groups
    .filter(([, keys]) => keys.length > 0)
    .map(([id, keys]) => ({ id, tab: id === 'properties' ? 'properties' : 'styles', title: GROUP_TITLES[id], keys, ...(BLOCK_FIELD_LABELS[type] ? { labels: BLOCK_FIELD_LABELS[type] } : {}), ...(BLOCK_FIELD_HINTS[type] ? { hints: BLOCK_FIELD_HINTS[type] } : {}) }));
}

/** The sections of the panel, each under the tab it belongs to. */
export const sectionsOf = (type: BlockType): { tab: Tab; id: GroupId; title: string; keys: string[] }[] => styleGroupsOf(type);

// Settings that only make sense for one kind of field are not offered for the others, instead of being offered and refused.
const NUMBER_FIELDS: ReadonlySet<string> = new Set(['min', 'max', 'step', 'stepper']);

export function isFieldShown(type: BlockType, values: Props, key: string): boolean {
  if (key === 'headerScroll') return values.id === LAYOUT_PARTS.header.id;
  if (key === 'textColor' || key === 'afterScroll') return values.overlay === 'home' || values.overlay === 'all';
  if (key === 'fadeColor') return (values.overlay === 'home' || values.overlay === 'all') && values.afterScroll === 'fade';
  if (type !== 'Input') return true;
  const kind = values.type ?? 'text';
  if (NUMBER_FIELDS.has(key)) return kind === 'number';
  if (key === 'multiline') return kind === 'text';
  if (key === 'rows') return values.multiline === true;
  return true;
}

export type EditResult = { props: Props; error?: string };

/**
 * Validates `raw` with the block's own zod field and writes it at `device`. A bad value is reported and not written;
 * an empty one clears an optional key.
 */
// A cleared field of a list item comes back as '' and Puck's own bookkeeping starts with an underscore: neither belongs in the page.
function withoutBlanks(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map((item) =>
    typeof item === 'object' && item !== null
      ? Object.fromEntries(Object.entries(item).filter(([key, value]) => value !== '' && value !== undefined && !key.startsWith('_')))
      : item,
  );
}

export function applyEdit(type: BlockType, props: Props, shown: Device, key: string, raw: unknown): EditResult {
  const device = ownKeyOf(type, key) ? 'desktop' : shown;
  const schema = shapeOf(type)[key];
  if (!schema) return { props, error: `Unknown field ${key}` };

  const empty = raw === undefined || raw === null || raw === '';
  const optional = schema.safeParse(undefined).success;
  if (empty && !optional) return { props, error: 'Required field' };
  if (empty) return { props: writeAt(props, device, key, undefined) };

  if (key === 'customCss' && typeof raw === 'string' && raw.length > MAX_CUSTOM_CSS) {
    return { props, error: `At most ${MAX_CUSTOM_CSS} characters` };
  }
  const parsed = schema.safeParse(withoutBlanks(raw));
  if (!parsed.success) return { props, error: humanMessage({ path: key, message: parsed.error.issues[0]?.message ?? '' }) };

  if (device !== 'desktop' && isAdaptiveKey(key)) {
    // A value equal to the one the device inherits, schema default included, is not stored.
    const inherited = readAt(props, device === 'mobile' ? 'tablet' : 'desktop', key) ?? (blockDefinitions[type].defaults as Props)[key];
    if (parsed.data === inherited) return { props: writeAt(props, device, key, undefined) };
  }
  return { props: writeAt(props, device, key, parsed.data) };
}

/** One message per issue the page validation would report for this customCss. */
export function cssIssues(text: string): string[] {
  return parseCustomCss(text).issues.map((issue) => issue.message);
}

/** What a field is displayed with at `device`: its stored value, else the schema default. */
export function displayValue(type: BlockType, props: Props, shown: Device, key: string): unknown {
  return readAt(props, ownKeyOf(type, key) ? 'desktop' : shown, key) ?? (blockDefinitions[type].defaults as Props)[key] ?? EFFECTIVE_DEFAULTS[key];
}

export function overriddenKeys(props: Props, device: Device, keys: readonly string[]): string[] {
  return keys.filter((k) =>
    device === 'desktop' ? RESETTABLE_AT_DESKTOP.has(k) && Object.hasOwn(props, k) : overridesAt(props, device, k),
  );
}

export interface ControlProps {
  fieldKey: string;
  value: unknown;
  onChange(value: unknown): void;
}

export interface StyleGroupViewProps {
  group: StyleGroupDef;
  device: Device;
  values: Props;
  errors: Record<string, string>;
  overridden: readonly string[];
  // The Puck control of one field; injected so the view needs no editor to render.
  Control: ComponentType<ControlProps>;
  // Which fields of the section apply to the block as it is now; all when left out.
  visible?(key: string): boolean;
  // A field that is more than a value, such as On click; given the key, returns its own control.
  special?(key: string): ReactNode;
  onChange(key: string, raw: unknown): void;
  onReset(key: string): void;
  onBlur?(key: string): void;
  onEnter?(key: string): void;
}

export function StyleGroupView({ group, device, values, errors, overridden, Control, visible, special, onChange, onReset, onBlur, onEnter }: StyleGroupViewProps) {
  const issues = group.keys.includes('customCss') ? cssIssues(String(values.customCss ?? '')) : [];
  const shown = (key: string) => group.keys.includes(key) && (visible?.(key) ?? true);
  const scopeOf = (key: string) => (device === 'desktop' ? undefined : isAdaptiveKey(key) ? device : 'all');

  const label = (key: string, text: string) => {
    const scope = scopeOf(key);
    return (
      <span className={styles.label}>
        {text}
        {scope && <span className={styles.scope}>{SCOPE_LABELS[scope]}</span>}
        {overridden.includes(key) && (
          <button type="button" className={styles.reset} data-reset={key} onClick={() => onReset(key)}>
            Reset
          </button>
        )}
      </span>
    );
  };
  const error = (key: string) =>
    errors[key] && (
      <p className={styles.error} role="alert">
        {errors[key]}
      </p>
    );
  const wrap = (key: string, children: ReactNode, className = styles.field) => {
    const scope = scopeOf(key);
    return (
      <div
        key={key}
        className={className}
        data-field={key}
        {...(scope ? { 'data-scope': scope } : {})}
        onBlur={() => onBlur?.(key)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') onEnter?.(key);
        }}
      >
        {children}
      </div>
    );
  };

  const sizeAxis = (axis: (typeof SIZE_AXES)[number]) => {
    if (!shown(axis.mode)) return null;
    const mode = values[axis.mode];
    return (
      <div key={axis.mode} className={styles.axis} data-size-axis={axis.mode}>
        {wrap(
          axis.mode,
          <>
            {label(axis.mode, axis.label)}
            <div className={styles.segments} role="group" aria-label={axis.label}>
              {SIZE_MODES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={styles.segment}
                  data-mode={option.value}
                  aria-pressed={mode === option.value}
                  onClick={() => onChange(axis.mode, option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {error(axis.mode)}
          </>,
        )}
        {mode === 'fixed' &&
          shown(axis.value) &&
          wrap(
            axis.value,
            <>
              {label(axis.value, `Fixed ${axis.label.toLowerCase()}`)}
              <Control fieldKey={axis.value} value={values[axis.value]} onChange={(value) => onChange(axis.value, value)} />
              {error(axis.value)}
            </>,
          )}
      </div>
    );
  };

  const limitKeys = LIMIT_KEYS.filter(shown);
  const limitsSet = limitKeys.filter((key) => values[key] !== undefined && values[key] !== '').length;
  const limitsFailed = limitKeys.some((key) => errors[key]);
  const limits = limitKeys.length > 0 && (
    <details className={styles.limits} data-style-subgroup="limits" {...(limitsFailed ? { open: true } : {})}>
      <summary className={styles.limitsTitle}>
        Limits
        {limitsSet > 0 && <span className={styles.count}>{limitsSet} set</span>}
      </summary>
      <p className={styles.hint}>The smallest and the largest size the block may take, whatever Width and Height say.</p>
      {SIZE_AXES.map((axis) => {
        const keys = axis.limits.filter(shown);
        return (
          keys.length > 0 && (
            <div key={axis.mode} className={styles.pair}>
              {keys.map((key) =>
                wrap(
                  key,
                  <>
                    {label(key, LIMIT_LABELS[key]!)}
                    <Control fieldKey={key} value={values[key]} onChange={(value) => onChange(key, value)} />
                    {error(key)}
                  </>,
                  styles.compact,
                ),
              )}
            </div>
          )
        );
      })}
    </details>
  );

  const rest = group.id === 'size' ? [] : group.keys;

  return (
    <details className={styles.group} data-style-group={group.id} open={group.id !== 'extra'}>
      <summary className={styles.title}>{group.title}</summary>
      <div className={styles.rows}>
        {group.keys.includes('customCss') && <p className={styles.hint}>{CUSTOM_CSS_HINT}</p>}
        {Object.entries(FIELD_HINTS).filter(([key]) => group.keys.includes(key) && (visible?.(key) ?? true)).map(([key, text]) => (
          <p key={key} className={styles.hint} data-field-hint={key}>
            {text}
          </p>
        ))}
        {Object.entries(group.hints ?? {})
          .filter(([name]) => {
            const [key, only] = name.split('=') as [string, string | undefined];
            return group.keys.includes(key) && (visible?.(key) ?? true) && (only === undefined || values[key] === only);
          })
          .map(([name, text]) => (
            <p key={name} className={styles.hint} data-field-hint={name}>
              {text}
            </p>
          ))}
        {group.keys.includes('headerScroll') && (visible?.('headerScroll') ?? true) && <p className={styles.hint}>{HEADER_SCROLL_HINT}</p>}
        {group.id === 'size' && SIZE_AXES.map(sizeAxis)}
        {group.id === 'size' && limits}
        {rest.filter((key) => visible?.(key) ?? true).map((key) =>
          wrap(
            key,
            <>
              {label(key, group.labels?.[key] ?? FIELD_LABELS[key] ?? key)}
              {special?.(key) ?? <Control fieldKey={key} value={values[key]} onChange={(value) => onChange(key, value)} />}
              {error(key)}
            </>,
          ),
        )}
        {issues.length > 0 && (
          <ul className={styles.issues} data-css-issues>
            {issues.map((message, i) => (
              <li key={i}>{message}</li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
