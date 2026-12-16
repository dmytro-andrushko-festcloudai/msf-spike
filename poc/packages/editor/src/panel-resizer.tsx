'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  clampWidth,
  readWidth,
  widthAfterDrag,
  widthAfterKey,
  writeWidth,
  type PanelLimits,
  type PanelSide,
} from './panel-size';

export interface PanelWidth {
  /** The width to render: the remembered one, kept inside the limits and what the window leaves. */
  width: number;
  /** The widest the panel may be right now. */
  ceiling: number;
  set(next: number): void;
  reset(): void;
}

/** The remembered width of one side panel. The stored value survives a narrow window and is used again in a wide one. */
export function usePanelWidth(side: PanelSide, limits: PanelLimits, ceiling: number): PanelWidth {
  const [stored, setStored] = useState(limits.initial);
  // Read after mount so the server and the first client render agree.
  useEffect(() => setStored(readWidth(side, limits)), [side, limits]);
  const width = clampWidth(stored, limits, ceiling);
  const set = useCallback(
    (next: number) => {
      const value = clampWidth(next, limits, ceiling);
      setStored(value);
      writeWidth(side, value);
    },
    [side, limits, ceiling],
  );
  const reset = useCallback(() => {
    setStored(limits.initial);
    writeWidth(side, limits.initial);
  }, [side, limits]);
  return { width, ceiling, set, reset };
}

/** Measures the width of the element with the panels, so the canvas keeps its minimum. */
export function useBodyWidth() {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return { ref: setElement, width };
}

interface ResizerProps {
  side: PanelSide;
  label: string;
  limits: PanelLimits;
  panel: PanelWidth;
  testId: string;
}

/** A draggable and keyboard-operable edge on the inner side of a panel. */
export function PanelResizer({ side, label, limits, panel, testId }: ResizerProps) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    document.body.classList.add('msf-shell--resizing');
    return () => document.body.classList.remove('msf-shell--resizing');
  }, [dragging]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width: panel.width };
    setDragging(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    panel.set(widthAfterDrag(drag.current.width, event.clientX - drag.current.x, side, limits, panel.ceiling));
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = widthAfterKey(event.key, event.shiftKey, side, panel.width, limits, panel.ceiling);
    if (next === null) return;
    event.preventDefault();
    panel.set(next);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={panel.width}
      aria-valuemin={limits.min}
      aria-valuemax={Math.max(limits.min, Math.min(limits.max, panel.ceiling))}
      tabIndex={0}
      title="Drag to resize, double-click to reset"
      data-testid={testId}
      data-side={side}
      data-dragging={dragging || undefined}
      className="msf-shell__resizer"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={onKeyDown}
      onDoubleClick={panel.reset}
    />
  );
}
