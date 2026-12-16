'use client';

import { useEffect, useSyncExternalStore } from 'react';
import styles from './popup.module.css';

export const PORTAL_HOST_ID = 'msf-portal';

let host: HTMLElement | null = null;
let mounted = 0;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const emit = () => listeners.forEach((l) => l());

/** The element every popup of the page is drawn into: null on the server, in the editor and until the host is mounted, and `*.Portal` renders nothing for a null container. */
export function usePortalContainer(): HTMLElement | null {
  return useSyncExternalStore(subscribe, () => host, () => null);
}

// The host itself carries the class, so it is excluded: it would be its own source.
const themeRoot = () => document.querySelector<HTMLElement>(`.theme-root:not(#${PORTAL_HOST_ID})`);

// Only the custom properties of the theme are copied: the page wrapper's own style (flex, height, background) would cover the window.
function mirrorTheme(target: HTMLElement): void {
  const names = (style: CSSStyleDeclaration) => Array.from({ length: style.length }, (_, i) => style.item(i));
  for (const name of names(target.style)) if (name !== '--msf-header-bottom') target.style.removeProperty(name);
  const source = themeRoot();
  if (!source) return;
  for (const name of names(source.style)) {
    if (name.startsWith('--')) target.style.setProperty(name, source.style.getPropertyValue(name));
  }
}

/** Sets `--msf-header-bottom` from the site header as it is now; a popup that sits under the header calls it when it opens. */
export function updateHeaderBottom(): void {
  if (!host) return;
  const header = document.querySelector('[data-site-header]');
  host.style.setProperty('--msf-header-bottom', `${Math.max(0, Math.round(header?.getBoundingClientRect().bottom ?? 0))}px`);
}

/** Mounts the one popup host in the body, once per page; never in the editor, where nothing may open over the canvas. */
export function PortalHost({ editor }: { editor?: boolean }): null {
  useEffect(() => {
    if (editor) return;
    if (mounted++ === 0) {
      host = document.createElement('div');
      host.id = PORTAL_HOST_ID;
      host.className = `theme-root ${styles.host}`;
      document.body.append(host);
      emit();
    }
    const target = host!;
    mirrorTheme(target);
    updateHeaderBottom();
    const source = themeRoot();
    const observer = new MutationObserver(() => mirrorTheme(target));
    if (source) observer.observe(source, { attributes: true, attributeFilter: ['style'] });
    return () => {
      observer.disconnect();
      if (--mounted === 0) {
        target.remove();
        host = null;
        emit();
      }
    };
  }, [editor]);
  return null;
}
