'use client';

import { createContext, useContext } from 'react';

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
