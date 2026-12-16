'use client';

import { useEffect } from 'react';

export const SOLID_AFTER = 24;
const BURGER_OPEN = '[data-header-burger][aria-expanded="true"]';

/**
 * Turns the header that lies over the first section solid once the page has scrolled a little, and keeps it solid
 * while the menu panel is open. It sets one attribute on the header's own element and reads only the scroll position.
 */
export function HeaderOverlay({ headerId }: { headerId: string }) {
  useEffect(() => {
    const header = document.getElementById(headerId);
    if (!header) return;
    const el = header;
    let frame: number | undefined;

    function update() {
      frame = undefined;
      const solid = window.scrollY > SOLID_AFTER || el.querySelector(BURGER_OPEN) !== null;
      if (solid) el.setAttribute('data-solid', 'true');
      else el.removeAttribute('data-solid');
    }
    function onScroll() {
      if (frame === undefined) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    const watcher = new MutationObserver(update);
    watcher.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
    return () => {
      window.removeEventListener('scroll', onScroll);
      watcher.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      el.removeAttribute('data-solid');
    };
  }, [headerId]);

  return null;
}
