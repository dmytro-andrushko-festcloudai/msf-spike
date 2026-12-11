import { createContext, type CSSProperties } from 'react';

/** The result of the host's `themedPage(theme)`. */
export interface CanvasPage {
  className: string;
  style: CSSProperties;
}

export interface ZoomState {
  /** `'auto'` fits the panel; a number is a manual scale. */
  mode: 'auto' | number;
  setMode: (mode: 'auto' | number) => void;
  /** The scale in effect. */
  scale: number;
  /** The scale `'auto'` would use. */
  fit: number;
  setFit: (fit: number) => void;
}

export const PageContext = createContext<CanvasPage | null>(null);
export const ZoomContext = createContext<ZoomState | null>(null);
