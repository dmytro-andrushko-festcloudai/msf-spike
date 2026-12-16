import type { ReactNode } from 'react';
import { SITE_PART_ZONE, layoutPartOf, type LayoutPart } from '@msf/block-schema';

export type PaletteZone = LayoutPart | undefined;

interface Item {
  type: string;
  props: { id?: unknown; children?: unknown };
}

/** The ready header and footer belong to one zone; every other block is offered everywhere. The server tree rule is the defence, this only keeps the palette from offering what would be refused. */
export const isOfferedIn = (type: string, zone: PaletteZone): boolean => {
  const own = (SITE_PART_ZONE as Record<string, LayoutPart>)[type];
  return own === undefined || own === zone;
};

export const offeredTypes = <T extends string>(types: readonly T[], zone: PaletteZone): T[] => types.filter((type) => isOfferedIn(type, zone));

const holds = (item: Item, id: string): boolean =>
  item.props.id === id || (Array.isArray(item.props.children) && (item.props.children as Item[]).some((child) => holds(child, id)));

/** The zone of the selected block: the header or footer container itself or anything inside it, else the page body. */
export function zoneOfSelection(content: readonly Item[], selectedId: string | undefined): PaletteZone {
  if (selectedId === undefined) return undefined;
  const top = content.find((item) => holds(item, selectedId));
  return top ? layoutPartOf(top as { props: { id: string } }) : undefined;
}

/** A tile of the Add panel; a block that is not offered in the zone leaves a marker that the stylesheet of the panel uses to hide the whole card. */
export function OfferedItem({ name, zone, children }: { name: string; zone: PaletteZone; children: ReactNode }) {
  return isOfferedIn(name, zone) ? <>{children}</> : <span data-msf-not-offered="" />;
}
