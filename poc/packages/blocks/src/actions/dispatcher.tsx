'use client';

import { useEffect } from 'react';
import { addLine, readCart, writeCart } from '../shop/cart';
import { readWishlist, toggleWishlistId, writeWishlist } from '../shop/wishlist';
import { closestAction, dispatch, type DispatchDeps } from './dispatch';

const browserDeps = (editor: boolean | undefined): DispatchDeps => ({
  editor,
  addToCart: (item) => writeCart(addLine(readCart(), item)),
  toggleWishlist: (id) => writeWishlist(toggleWishlistId(readWishlist(), id)),
  element: (id) => document.getElementById(id),
});

/** One click listener for the whole page: the markup only names an action, and the code that runs is fixed here. */
export function ActionDispatcher({ editor }: { editor?: boolean }): null {
  useEffect(() => {
    if (editor) return;
    const onClick = (event: MouseEvent) => {
      const attrs = closestAction(event.target instanceof Element ? event.target : null);
      if (attrs) dispatch(attrs, browserDeps(false));
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [editor]);
  return null;
}
