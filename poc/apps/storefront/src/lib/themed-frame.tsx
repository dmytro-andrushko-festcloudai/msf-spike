import { createContext, useContext, type ReactNode } from 'react';
import type { Overrides } from '@puckeditor/core';
import { themedPage } from './theme';

const ThemeContext = createContext<Record<string, string>>({});

// The editor emits a node's customCss as a plain <style> next to the node, so a parent's `& > * { display: block }`
// would print the rule text on the canvas. It sits last in the wrapper, after the canvas content.
//
// Puck's `._DropZone { width: 100%; height: 100% }` lands on every Stack, because a Stack's slot element is its root:
// a hug Stack would fill its parent on the canvas and hug its content on the site. The slot's `min-height`
// (minEmptyHeight, the drop target of an empty Stack) is not touched. `:where()` keeps the selector at one
// attribute, which beats Puck's single class by coming later and loses to a node's width atom.
//
// On the site the page is `main.theme-root`, a flex column whose items are the top-level nodes; on the canvas Puck puts
// them in a block-level root zone, so margins collapse, auto margins and hug widths differ, and a Footer's
// `margin-top: auto` (inside Puck's wrapper) cannot reach the bottom. The root zone becomes the flex column and
// the wrapper of a Footer takes the auto margin (a Stack, which carries the dropzone attribute, must not: it may merely contain a footer element).
export const CANVAS_CSS = [
  '.theme-root style { display: none !important }',
  ':where([data-puck-component])[data-puck-dropzone] { width: auto; height: auto }',
  '.theme-root > [data-puck-dropzone] { display: flex; flex-direction: column; flex: 1 }',
  '.theme-root > [data-puck-dropzone] > [data-puck-component]:not([data-puck-dropzone]):has(> footer) { margin-top: auto }',
].join('\n');

export const CanvasTheme = ThemeContext.Provider;

/**
 * Puck renders `overrides.iframe` as a component type, so a new function identity remounts the whole canvas:
 * this one never changes and takes the theme from context (a portal keeps context inside the iframe).
 * It runs in the canvas iframe only, so the editor chrome keeps its own look. An unloaded theme renders the
 * same wrapper with the default colours, so the DOM does not change shape when the theme arrives.
 * `translate="no"` stands in for the `notranslate` class that Puck 0.24 puts on the iframe body and 0.23.0 lacks.
 */
export function CanvasFrame({ children }: { children?: ReactNode }) {
  return (
    <div translate="no" {...themedPage(useContext(ThemeContext))}>
      {children}
      <style>{CANVAS_CSS}</style>
    </div>
  );
}

export function withCanvasFrame<T extends Partial<Overrides>>(overrides: T): T & { iframe: typeof CanvasFrame } {
  return { ...overrides, iframe: CanvasFrame };
}
