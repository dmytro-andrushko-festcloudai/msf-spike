'use client';

import { createContext, createElement, useContext, type Ref } from 'react';
import { isMediaUrl, withMediaBase } from '@msf/block-schema';

export interface ListItemData {
  title: string;
  text?: string;
  image?: string;
  href?: string;
}

const ItemContext = createContext<ListItemData | null>(null);

export const ItemProvider = ItemContext.Provider;

/** The item of the list the block is drawn for, or null outside a list. */
export const useItem = (): ListItemData | null => useContext(ItemContext);

export interface ItemTextProps {
  field: 'title' | 'text';
  tag: string;
  id?: string;
  className: string;
  elRef?: Ref<HTMLElement>;
}

/** The text element of a block whose content is a field of the item being drawn; nothing when there is no such field. */
export function ItemText({ field, tag, id, className, elRef }: ItemTextProps) {
  const value = useItem()?.[field];
  if (!value) return null;
  return createElement(tag, { id, className, ref: elRef }, value);
}

export interface ItemImageProps {
  id?: string;
  className: string;
  mediaBase?: string;
  elRef?: Ref<HTMLImageElement>;
}

/** The picture of the item being drawn, only when it is a library picture, named by the title of the item. */
export function ItemImage({ id, className, mediaBase, elRef }: ItemImageProps) {
  const item = useItem();
  if (!item || !isMediaUrl(item.image)) return null;
  return <img id={id} className={className} src={withMediaBase(item.image, mediaBase)} alt={item.title} ref={elRef} />;
}
