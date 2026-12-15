import { CLICK_KEYS, propsOfOnClick, walkNodes, type OnClick, type PageNode } from '@msf/block-schema';

export type ClickOptionId = 'none' | 'link' | 'scroll' | 'show' | 'hide' | 'toggle' | 'open' | 'close' | 'next' | 'previous' | 'addToCart' | 'toggleWishlist' | 'submit';

export interface OnClickOption {
  id: ClickOptionId;
  label: string;
  disabled?: true;
  hint?: string;
}

export interface BlockChoice {
  id: string;
  label: string;
}

const LABELS: Record<ClickOptionId, string> = {
  none: 'Do nothing',
  link: 'Open a link',
  scroll: 'Scroll to a section',
  show: 'Show another block',
  hide: 'Hide another block',
  toggle: 'Show or hide another block',
  open: 'Open a popup',
  close: 'Close a popup',
  next: 'Next slide',
  previous: 'Previous slide',
  addToCart: 'Add to cart',
  toggleWishlist: 'Add to wishlist',
  submit: 'Send the form',
};

export const NO_POPUP = 'Add a popup to this page first';
export const NO_CAROUSEL = 'Add a carousel to this page first';
export const NO_NAMED_BLOCKS = 'This page has no named blocks yet: give a block a name first';

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value : undefined);

/** The blocks a click can point at: the ones the owner has given a name, not the block being edited. */
export function blockChoices(page: PageNode[], selfId: string): BlockChoice[] {
  const out: BlockChoice[] = [];
  walkNodes(page, (node) => {
    const label = text(node.props.displayName);
    if (label && node.props.id !== selfId) out.push({ id: node.props.id, label });
  });
  return out;
}

/** The popups of the page, named the way the owner sees them: by name, then by label. */
export function popupChoices(page: PageNode[]): BlockChoice[] {
  const out: BlockChoice[] = [];
  walkNodes(page, (node) => {
    if (node.type === 'Modal') out.push({ id: node.props.id, label: text(node.props.displayName) ?? text(node.props.label) ?? 'Popup' });
  });
  return out;
}

/** The carousels of the page, named the way the owner sees them. */
export function carouselChoices(page: PageNode[]): BlockChoice[] {
  const out: BlockChoice[] = [];
  walkNodes(page, (node) => {
    if (node.type === 'Carousel') out.push({ id: node.props.id, label: text(node.props.displayName) ?? 'Carousel' });
  });
  return out;
}

/** The number fields of the page a visitor can fill in to say how many to buy; fields in a repeated block are left out, their id is shared. */
export function quantityChoices(page: PageNode[]): BlockChoice[] {
  const out: BlockChoice[] = [];
  const trail: PageNode[] = [];
  walkNodes(page, (node, info) => {
    trail.length = info.depth - 1;
    if (node.type === 'Input' && node.props.type === 'number' && !trail.some((a) => a.type === 'List')) {
      out.push({ id: node.props.id, label: text(node.props.displayName) ?? text(node.props.label) ?? 'Number field' });
    }
    trail.push(node);
  });
  return out;
}

/** Only the choices that make sense for this block on this page; the ones that need a named block wait until there is one. */
export function optionsFor(page: PageNode[], selfId: string, hasProduct: boolean): OnClickOption[] {
  let selfType: string | undefined;
  let inForm = false;
  const ancestors: PageNode[] = [];
  walkNodes(page, (node, info) => {
    ancestors.length = info.depth - 1;
    if (node.props.id === selfId) {
      selfType = node.type;
      inForm = ancestors.some((a) => a.type === 'Stack' && a.props.as === 'form');
    }
    ancestors.push(node);
  });

  const needsBlock = blockChoices(page, selfId).length === 0;
  const pick = (id: ClickOptionId): OnClickOption => ({ id, label: LABELS[id] });
  const blockOption = (id: ClickOptionId): OnClickOption => (needsBlock ? { ...pick(id), disabled: true, hint: NO_NAMED_BLOCKS } : pick(id));

  const noPopup = popupChoices(page).length === 0;
  const popupOption = (id: ClickOptionId): OnClickOption => (noPopup ? { ...pick(id), disabled: true, hint: NO_POPUP } : pick(id));

  const noCarousel = carouselChoices(page).length === 0;
  const carouselOption = (id: ClickOptionId): OnClickOption => (noCarousel ? { ...pick(id), disabled: true, hint: NO_CAROUSEL } : pick(id));

  const options: OnClickOption[] = [
    pick('none'),
    pick('link'),
    blockOption('scroll'),
    blockOption('show'),
    blockOption('hide'),
    blockOption('toggle'),
    popupOption('open'),
    popupOption('close'),
    carouselOption('next'),
    carouselOption('previous'),
  ];
  if (hasProduct && (selfType === 'Button' || selfType === 'Image')) options.push(pick('addToCart'), pick('toggleWishlist'));
  if (selfType === 'Button' && inForm) options.push(pick('submit'));
  return options;
}

export function optionIdOf(click: OnClick): ClickOptionId {
  if (click.kind === 'invoke') return click.method === 'show' ? 'show' : click.method === 'hide' ? 'hide' : click.method === 'open' ? 'open' : click.method === 'close' ? 'close' : click.method === 'next' ? 'next' : click.method === 'previous' ? 'previous' : 'toggle';
  return click.kind;
}

export interface ClickDraft {
  href?: string;
  newTab?: boolean;
  block?: string;
  quantityFrom?: string;
}

/** The click for a choice and what was filled in, or nothing while something is still missing. */
export function clickOf(option: ClickOptionId, draft: ClickDraft): OnClick | undefined {
  switch (option) {
    case 'none':
      return { kind: 'none' };
    case 'link':
      return draft.href ? { kind: 'link', href: draft.href, newTab: draft.newTab === true } : undefined;
    case 'scroll':
      return draft.block ? { kind: 'scroll', id: draft.block } : undefined;
    case 'show':
    case 'hide':
    case 'toggle':
    case 'open':
    case 'close':
    case 'next':
    case 'previous':
      return draft.block ? { kind: 'invoke', target: draft.block, method: option } : undefined;
    case 'addToCart':
      return { kind: 'addToCart', ...(draft.quantityFrom ? { quantityFrom: draft.quantityFrom } : {}) };
    default:
      return { kind: option };
  }
}

/** Writes a choice over the previous one: nothing of the old choice is left in the props. */
export function applyClick(props: Record<string, unknown>, click: OnClick): Record<string, unknown> {
  const kept = Object.fromEntries(Object.entries(props).filter(([key]) => !(CLICK_KEYS as readonly string[]).includes(key)));
  return { ...kept, ...propsOfOnClick(click) };
}
