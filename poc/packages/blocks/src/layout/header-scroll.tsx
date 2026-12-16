'use client';

import { useEffect } from 'react';

const THRESHOLD = 10;
const TOP_ZONE = 64;
const OPEN = '[aria-expanded="true"], [data-popup-open], [data-open], details[open]';

/**
 * Hides the header zone with the given id while the page scrolls down and shows it when it scrolls up.
 * It reads only the scroll position and the header's own DOM, and never hides a header the visitor is using.
 */
export function HeaderScroll({ headerId, editor = false }: { headerId: string; editor?: boolean }) {
  useEffect(() => {
    const header = document.getElementById(headerId);
    if (editor || !header) return;
    const el = header;

    let anchor = window.scrollY;
    let frame: number | undefined;
    const show = () => el.removeAttribute('data-header-hidden');
    // A click on a button leaves focus on it for good, so only focus that a keyboard user can see counts.
    const keyboardInside = () => {
      const active = document.activeElement;
      return active !== null && el.contains(active) && active.matches(':focus-visible');
    };
    const inUse = () => keyboardInside() || el.querySelector(OPEN) !== null;

    function update() {
      frame = undefined;
      const y = window.scrollY;
      if (y <= TOP_ZONE || inUse()) {
        show();
        anchor = y;
        return;
      }
      const moved = y - anchor;
      if (Math.abs(moved) <= THRESHOLD) return;
      if (moved > 0) el.setAttribute('data-header-hidden', 'true');
      else show();
      anchor = y;
    }
    function onScroll() {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('focusin', show);
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame !== undefined) cancelAnimationFrame(frame);
      el.removeEventListener('focusin', show);
      show();
    };
  }, [headerId, editor]);

  return null;
}
