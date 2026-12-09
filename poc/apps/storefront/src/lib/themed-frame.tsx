import { createContext, useContext, type ReactNode } from 'react';
import type { Overrides } from '@puckeditor/core';
import { themedPage } from './theme';

const ThemeContext = createContext<Record<string, string>>({});

// The editor emits a node's customCss as a plain <style> next to the node, so a parent's `& > * { display: block }`
// would print the rule text on the canvas. It sits last in the wrapper, after the canvas content.
export const CANVAS_CSS = '.theme-root style { display: none !important }';

export const CanvasTheme = ThemeContext.Provider;

/**
 * Puck renders `overrides.iframe` as a component type, so a new function identity remounts the whole canvas:
 * this one never changes and takes the theme from context (a portal keeps context inside the iframe).
 * It runs in the canvas iframe only, so the editor chrome keeps its own look. An unloaded theme renders the
 * same wrapper with the default colours, so the DOM does not change shape when the theme arrives.
 */
export function CanvasFrame({ children }: { children?: ReactNode }) {
  return (
    <div {...themedPage(useContext(ThemeContext))}>
      {children}
      <style>{CANVAS_CSS}</style>
    </div>
  );
}

export function withCanvasFrame<T extends Partial<Overrides>>(overrides: T): T & { iframe: typeof CanvasFrame } {
  return { ...overrides, iframe: CanvasFrame };
}
