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
    let frame = false;
    const show = () => el.removeAttribute('data-header-hidden');
    const inUse = () => el.contains(document.activeElement) || el.querySelector(OPEN) !== null;

    function update() {
      frame = false;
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
      if (frame) return;
      frame = true;
      requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('focusin', show);
    return () => {
      window.removeEventListener('scroll', onScroll);
      el.removeEventListener('focusin', show);
      show();
    };
  }, [headerId, editor]);

  return null;
}
