export interface PanelLimits {
  min: number;
  max: number;
  initial: number;
}

export const LEFT_PANEL: PanelLimits = { min: 220, max: 480, initial: 260 };
export const RIGHT_PANEL: PanelLimits = { min: 280, max: 560, initial: 280 };
export const MIN_CANVAS_WIDTH = 320;
export const RAIL_WIDTH = 48;
export const KEY_STEP = 16;
export const KEY_STEP_LARGE = 64;

export type PanelSide = 'left' | 'right';
const STORAGE_KEYS: Record<PanelSide, string> = { left: 'msf-editor:left-width', right: 'msf-editor:right-width' };

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * The widest a panel may get so the canvas keeps its minimum: what is left of the body after the rail,
 * the canvas and the other panel. Never below the panel's own minimum.
 */
export function maxPanelWidth(limits: PanelLimits, bodyWidth: number, otherPanelWidth: number, railWidth = RAIL_WIDTH): number {
  if (!(bodyWidth > 0)) return limits.max;
  return clamp(bodyWidth - railWidth - otherPanelWidth - MIN_CANVAS_WIDTH, limits.min, limits.max);
}

export function clampWidth(value: number, limits: PanelLimits, ceiling = limits.max): number {
  if (!Number.isFinite(value)) return limits.initial;
  return clamp(Math.round(value), limits.min, Math.min(limits.max, ceiling));
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readWidth(side: PanelSide, limits: PanelLimits): number {
  try {
    const raw = storage()?.getItem(STORAGE_KEYS[side]);
    if (raw == null || !/^\d{1,4}$/.test(raw)) return limits.initial;
    return clampWidth(Number(raw), limits);
  } catch {
    return limits.initial;
  }
}

export function writeWidth(side: PanelSide, width: number): void {
  try {
    storage()?.setItem(STORAGE_KEYS[side], String(Math.round(width)));
  } catch {
    // Storage may be full or blocked; the width simply is not remembered.
  }
}

/** The width after an arrow, Home or End key, or `null` when the key is not a resize key. */
export function widthAfterKey(
  key: string,
  shift: boolean,
  side: PanelSide,
  current: number,
  limits: PanelLimits,
  ceiling = limits.max,
): number | null {
  const step = shift ? KEY_STEP_LARGE : KEY_STEP;
  // The handle sits on the inner edge: moving it right widens the left panel and narrows the right one.
  const grow = side === 'left' ? 1 : -1;
  let next: number;
  if (key === 'ArrowRight') next = current + grow * step;
  else if (key === 'ArrowLeft') next = current - grow * step;
  else if (key === 'Home') next = limits.min;
  else if (key === 'End') next = limits.max;
  else return null;
  return clampWidth(next, limits, ceiling);
}

/** The width while dragging: `delta` is the pointer's horizontal move since the drag started. */
export function widthAfterDrag(start: number, delta: number, side: PanelSide, limits: PanelLimits, ceiling = limits.max): number {
  return clampWidth(start + (side === 'left' ? delta : -delta), limits, ceiling);
}
