import { z } from 'zod';
import type { BlockType } from './blocks';
import { AnchorHref, Href } from './href';

export const ACTION_NAMES = ['none', 'addToCart', 'toggleWishlist', 'invoke', 'submit'] as const;
export type ActionName = (typeof ACTION_NAMES)[number];

/** What `invoke` can do to any block; a block with methods of its own adds them to `methodRegistry`. */
export const GENERAL_METHODS = ['show', 'hide', 'toggle'] as const;

export const linkProps = {
  href: Href.or(AnchorHref).optional(),
  newTab: z.boolean().optional(),
};

const TARGET_MESSAGE = 'Choose which block to control';

export const actionProps = {
  action: z.enum(ACTION_NAMES).optional(),
  target: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/, { message: TARGET_MESSAGE })
    .optional(),
  method: z
    .string()
    .regex(/^[a-z][A-Za-z0-9]{0,29}$/, { message: 'Choose what the block should do' })
    .optional(),
  arg: z.string().max(200).optional(),
  quantityFrom: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/, { message: 'Choose a number field on this page' })
    .optional(),
};

export interface ActionDef {
  needsProduct: boolean;
  params: z.ZodType;
}

export const actionRegistry: Record<ActionName, ActionDef> = {
  none: { needsProduct: false, params: z.strictObject({}) },
  addToCart: { needsProduct: true, params: z.strictObject({}) },
  toggleWishlist: { needsProduct: true, params: z.strictObject({}) },
  invoke: {
    needsProduct: false,
    params: z.strictObject({ target: actionProps.target.unwrap(), method: actionProps.method.unwrap(), arg: actionProps.arg }),
  },
  submit: { needsProduct: false, params: z.strictObject({}) },
};

/** Methods of a block beyond `GENERAL_METHODS`, with the schema of the argument; empty until a block is controllable. */
export const methodRegistry: Partial<Record<BlockType, Record<string, z.ZodType>>> = {
  Input: { stepUp: z.undefined().optional(), stepDown: z.undefined().optional() },
  Modal: { open: z.undefined().optional(), close: z.undefined().optional() },
  Carousel: { next: z.undefined().optional(), previous: z.undefined().optional() },
  List: { setPage: z.string() },
};

export type OnClick =
  | { kind: 'none' }
  | { kind: 'link'; href: string; newTab: boolean }
  | { kind: 'scroll'; id: string }
  | { kind: 'invoke'; target: string; method: string; arg?: string }
  | { kind: 'addToCart'; quantityFrom?: string }
  | { kind: 'toggleWishlist' }
  | { kind: 'submit' };

export interface ClickProps {
  href?: string;
  action?: string;
  target?: string;
  method?: string;
  arg?: string;
  quantityFrom?: string;
  newTab?: boolean;
}

/** Every prop the "On click" choice writes; the editor removes all of them before writing a new choice. */
export const CLICK_KEYS = ['href', 'newTab', 'action', 'target', 'method', 'arg', 'quantityFrom'] as const;

export const isAction = (value: unknown): value is ActionName => (ACTION_NAMES as readonly unknown[]).includes(value);

export function onClickOf(props: ClickProps): OnClick {
  const { action } = props;
  if (isAction(action) && action !== 'none') {
    if (action === 'invoke') {
      return { kind: 'invoke', target: props.target ?? '', method: props.method ?? '', ...(props.arg === undefined ? {} : { arg: props.arg }) };
    }
    if (action === 'addToCart') return { kind: 'addToCart', ...(props.quantityFrom === undefined ? {} : { quantityFrom: props.quantityFrom }) };
    return { kind: action };
  }
  const { href } = props;
  if (typeof href === 'string' && href !== '') {
    return href.startsWith('#') ? { kind: 'scroll', id: href.slice(1) } : { kind: 'link', href, newTab: props.newTab === true };
  }
  return { kind: 'none' };
}

export function propsOfOnClick(click: OnClick): Record<string, unknown> {
  switch (click.kind) {
    case 'none':
      return {};
    case 'link':
      return { href: click.href, ...(click.newTab ? { newTab: true } : {}) };
    case 'scroll':
      return { href: `#${click.id}` };
    case 'invoke':
      return { action: 'invoke', target: click.target, method: click.method, ...(click.arg === undefined ? {} : { arg: click.arg }) };
    case 'addToCart':
      return { action: 'addToCart', ...(click.quantityFrom === undefined ? {} : { quantityFrom: click.quantityFrom }) };
    default:
      return { action: click.kind };
  }
}

export interface ClickIssue {
  field: 'href' | 'action' | 'target' | 'method';
  message: string;
}

/** The rules that look at several click fields together; one field alone is checked by its own schema. */
export function clickIssues(props: ClickProps): ClickIssue[] {
  const { action } = props;
  const hasAction = action !== undefined && action !== 'none';
  if (hasAction && typeof props.href === 'string' && props.href !== '') {
    return [{ field: 'action', message: 'Choose either a link or an action' }];
  }
  if (action === 'invoke') {
    const issues: ClickIssue[] = [];
    if (!props.target) issues.push({ field: 'target', message: TARGET_MESSAGE });
    if (!props.method) issues.push({ field: 'method', message: 'Choose what the block should do' });
    return issues;
  }
  const stray = (['target', 'method'] as const).filter((field) => props[field] !== undefined);
  return stray.map((field) => ({ field, message: 'This choice is only used when controlling another block' }));
}
