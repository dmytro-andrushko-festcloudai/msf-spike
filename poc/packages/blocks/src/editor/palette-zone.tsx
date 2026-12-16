import type { ReactNode } from 'react';
import { SITE_PART_ZONE, layoutPartOf, validateTree, type LayoutPart, type PageNode } from '@msf/block-schema';

export type PaletteZone = LayoutPart | undefined;

interface Item {
  type: string;
  props: { id?: unknown } & Record<string, unknown>;
}

const isItem = (value: unknown): value is Item => typeof value === 'object' && value !== null && typeof (value as Item).type === 'string' && typeof (value as Item).props === 'object' && (value as Item).props !== null;

/** The blocks inside a block, in whatever slot they stand: `children`, the body of a Modal, a panel of an Accordion. */
function* inside(item: Item): Generator<Item> {
  const walk = function* (value: unknown): Generator<Item> {
    if (Array.isArray(value)) for (const entry of value) yield* walk(entry);
    else if (isItem(value)) yield value;
  };
  for (const value of Object.values(item.props)) if (Array.isArray(value)) yield* walk(value);
}

const holds = (item: Item, id: string): boolean => item.props.id === id || [...inside(item)].some((child) => holds(child, id));
const contains = (item: Item, type: string): boolean => item.type === type || [...inside(item)].some((child) => contains(child, type));

/** The ready header and footer belong to one zone, and one block each; every other block is offered everywhere. The server tree rule is the defence, this only keeps the palette from offering what would be refused. */
export const isOfferedIn = (type: string, zone: PaletteZone, hasReady = false): boolean => {
  const own = (SITE_PART_ZONE as Record<string, LayoutPart>)[type];
  return own === undefined || (own === zone && !hasReady);
};

export const offeredTypes = <T extends string>(types: readonly T[], zone: PaletteZone, hasReady = false): T[] => types.filter((type) => isOfferedIn(type, zone, hasReady));

const topOf = (content: readonly Item[], selectedId: string | undefined) => (selectedId === undefined ? undefined : content.find((item) => holds(item, selectedId)));

/** The zone of the selected block: the header or footer container itself or anything inside it, in any slot, else the page body. */
export function zoneOfSelection(content: readonly Item[], selectedId: string | undefined): PaletteZone {
  const top = topOf(content, selectedId);
  return top ? layoutPartOf(top as { props: { id: string } }) : undefined;
}

export interface PaletteState {
  zone: PaletteZone;
  /** The zone already holds its ready block. */
  hasReady: boolean;
}

export function paletteState(content: readonly Item[], selectedId: string | undefined): PaletteState {
  const top = topOf(content, selectedId);
  const zone = top ? layoutPartOf(top as { props: { id: string } }) : undefined;
  const type = (Object.keys(SITE_PART_ZONE) as (keyof typeof SITE_PART_ZONE)[]).find((t) => SITE_PART_ZONE[t] === zone);
  return { zone, hasReady: top !== undefined && type !== undefined && contains(top, type) };
}

/** The state as one string, so a selector of the editor store returns something it can compare. */
export const paletteKey = (content: readonly Item[], selectedId: string | undefined): string => {
  const { zone, hasReady } = paletteState(content, selectedId);
  return `${zone ?? ''}|${hasReady}`;
};

export const stateOfKey = (key: string): PaletteState => {
  const [zone, ready] = key.split('|');
  return { zone: zone === 'header' || zone === 'footer' ? zone : undefined, hasReady: ready === 'true' };
};

export function noteFor({ zone, hasReady }: PaletteState): string | undefined {
  if (zone === undefined) return 'To add a ready header or footer, select the header or footer area first';
  if (hasReady) return `This area already has a ${zone}. Delete it first to add another one`;
  return undefined;
}

/** The line above the tiles of the Add panel that tells why the ready header or footer is not offered. */
export function PaletteNote({ state, className }: { state: PaletteState; className?: string }) {
  const note = noteFor(state);
  return note ? (
    <p className={className} data-msf-palette-note="">
      {note}
    </p>
  ) : null;
}

/** A tile of the Add panel; a block that is not offered leaves a marker that the stylesheet of the panel uses to hide the whole card. */
export function OfferedItem({ name, zone, hasReady = false, children }: { name: string; zone: PaletteZone; hasReady?: boolean; children: ReactNode }) {
  return isOfferedIn(name, zone, hasReady) ? <>{children}</> : <span data-msf-not-offered="" />;
}

/** The problems of the page that the tree rules find, by the id of the block they belong to, in the words of the rules. */
export function blockNotices(content: readonly Item[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!Array.isArray(content)) return out;
  let issues;
  try {
    issues = validateTree(content as unknown as PageNode[]);
  } catch {
    return out;
  }
  for (const { path, message } of issues) {
    let node: unknown = { content };
    const parts = path.split('.').slice(0, -2);
    for (const part of parts) node = (node as Record<string, unknown> | undefined)?.[part];
    const id = (node as { props?: { id?: unknown } } | undefined)?.props?.id;
    if (typeof id === 'string') out.set(id, [...(out.get(id) ?? []), message]);
  }
  return out;
}
