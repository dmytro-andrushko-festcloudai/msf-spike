'use client';

import { useEffect } from 'react';
import { addLine, readCart, writeCart } from '../shop/cart';
import { readWishlist, toggleWishlistId, writeWishlist } from '../shop/wishlist';
import { stepNumber } from '../primitives/number-step';
import { moveCarousel } from './carousel-scroll';
import { closestAction, dispatch, type DispatchDeps } from './dispatch';

function stepNumberOf(id: string, direction: 1 | -1): void {
  const block = document.getElementById(id);
  const input = block instanceof HTMLInputElement ? block : block?.querySelector('input[type="number"]');
  if (input instanceof HTMLInputElement && input.type === 'number') stepNumber(input, direction);
}

function quantityFieldOf(id: string): string | null {
  const block = document.getElementById(id);
  const input = block instanceof HTMLInputElement ? block : block?.querySelector('input[type="number"]');
  return input instanceof HTMLInputElement && input.type === 'number' ? input.value : null;
}

function changeDialog(id: string, change: 'open' | 'close'): void {
  const block = document.getElementById(id);
  if (!(block instanceof HTMLDialogElement)) return;
  if (change === 'close') block.close();
  else if (!block.open) block.showModal();
}

function setListPage(id: string, page: number): void {
  document.getElementById(id)?.dispatchEvent(new CustomEvent('msf:setpage', { detail: page }));
}

const browserDeps = (editor: boolean | undefined): DispatchDeps => ({
  editor,
  addToCart: (item, quantity) => writeCart(addLine(readCart(), item, quantity)),
  quantityOf: quantityFieldOf,
  toggleWishlist: (id) => writeWishlist(toggleWishlistId(readWishlist(), id)),
  element: (id) => document.getElementById(id),
  stepNumber: stepNumberOf,
  dialog: changeDialog,
  slide: (id, direction) => moveCarousel(document.getElementById(id), direction),
  page: setListPage,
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
