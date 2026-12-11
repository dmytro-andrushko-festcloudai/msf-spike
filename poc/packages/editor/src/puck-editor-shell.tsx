'use client';

import '@puckeditor/core/puck.css';
import './canvas-tokens.css';
import './canvas-reset.css';
import './canvas.css';
import './zoom-control.css';
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ActionBar, Puck, createUsePuck, type Config, type Data, type Overrides, type Plugin, type UiState, type Viewports } from '@puckeditor/core';
import { VIEWPORTS } from '@msf/blocks';
import { fitScale, stepZoom, ZOOM_STEPS } from './canvas-zoom';

const usePuck = createUsePuck();

/** The result of the host's `themedPage(theme)`. */
export interface CanvasPage {
  className: string;
  style: CSSProperties;
}

export interface PuckEditorShellProps {
  config: Config;
  data: Data;
  theme: CanvasPage;
  onChange?: (data: Data) => void;
  onPublish?: (data: Data) => void;
  headerTitle?: string;
  /** Rendered inside Puck's header, so it may use Puck's hooks. Keep its identity stable: a new one remounts it. */
  headerActions?: Overrides['headerActions'];
  /** The device widths; the first one is shown on open. */
  viewports?: Viewports;
  plugins?: Plugin[];
  overrides?: Partial<Overrides>;
}

/** Puck does not size the canvas without an iframe, so the wrapper takes the current viewport width itself: a device wider than the panel keeps that layout width (the container queries see it) and is scaled down as a picture. */
export function canvasPageStyle(page: CanvasPage, width: number | string | undefined): CSSProperties {
  return { ...page.style, width: typeof width === 'number' ? width : '100%', marginInline: 'auto' };
}

const PageContext = createContext<CanvasPage | null>(null);

interface ZoomState {
  /** `'auto'` fits the panel; a number is a manual scale. */
  mode: 'auto' | number;
  setMode: (mode: 'auto' | number) => void;
  /** The scale in effect. */
  scale: number;
  setFit: (fit: number) => void;
}

const ZoomContext = createContext<ZoomState | null>(null);

function useZoomState(): ZoomState {
  const [mode, setMode] = useState<'auto' | number>('auto');
  const [fit, setFit] = useState(1);
  return useMemo(() => ({ mode, setMode, scale: mode === 'auto' ? fit : mode, setFit }), [mode, fit]);
}

// Puck only leaves Delete out of the bar; this says why.
function RequiredActionBar({ label, children, parentAction }: { label?: string; children: ReactNode; parentAction: ReactNode }) {
  const required = usePuck((s) => (s.selectedItem ? s.config.components[s.selectedItem.type]?.permissions?.delete === false : false));
  return (
    <ActionBar>
      <ActionBar.Group>
        {parentAction}
        {label && <ActionBar.Label label={label} />}
        {required && <ActionBar.Label label={'\u{1F512} Required'} />}
      </ActionBar.Group>
      <ActionBar.Group>{children}</ActionBar.Group>
    </ActionBar>
  );
}

function CanvasPreview({ children }: { children?: ReactNode }) {
  const page = useContext(PageContext)!;
  const zoom = useContext(ZoomContext)!;
  const width = usePuck((s) => s.appState.ui.viewports.current.width);
  const outer = useRef<HTMLDivElement>(null);
  const [layoutHeight, setLayoutHeight] = useState(0);
  const { setMode, setFit } = zoom;
  const deviceWidth = typeof width === 'number' ? width : undefined;

  // Puck also resets its own zoom to auto when the viewport changes.
  useLayoutEffect(() => setMode('auto'), [width, setMode]);

  useLayoutEffect(() => {
    const el = outer.current;
    const panel = el?.parentElement;
    if (!el || !panel) return;
    const page = el.firstElementChild as HTMLElement;
    const measure = () => {
      setFit(fitScale(panel.clientWidth, deviceWidth));
      setLayoutHeight(page.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    observer.observe(page);
    return () => observer.disconnect();
  }, [deviceWidth, setFit]);

  const scale = zoom.scale;
  return (
    <div
      ref={outer}
      className="msf-zoom"
      data-testid="canvas-zoom"
      data-scale={scale}
      style={{ width: deviceWidth === undefined ? '100%' : deviceWidth * scale, height: layoutHeight ? layoutHeight * scale : undefined }}
    >
      <div translate="no" className={`${page.className} msf-canvas`} style={{ ...canvasPageStyle(page, width), '--msf-zoom': scale } as CSSProperties}>
        {children}
      </div>
    </div>
  );
}

function ZoomControl() {
  const { mode, setMode, scale } = useContext(ZoomContext)!;
  return (
    <div className="msf-zoom-control" role="group" aria-label="Canvas zoom">
      <button type="button" data-testid="zoom:out" aria-label="Zoom out" disabled={scale <= ZOOM_STEPS[0]} onClick={() => setMode(stepZoom(scale, -1))}>
        {'\u2212'}
      </button>
      <span data-testid="zoom:label" className="msf-zoom-control__label">
        {Math.round(scale * 100)}%
      </span>
      <button type="button" data-testid="zoom:in" aria-label="Zoom in" disabled={scale >= ZOOM_STEPS[ZOOM_STEPS.length - 1]!} onClick={() => setMode(stepZoom(scale, 1))}>
        +
      </button>
      <button type="button" data-testid="zoom:auto" aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>
        Auto
      </button>
    </div>
  );
}

const IFRAME = { enabled: false } as const;

export function PuckEditorShell({
  config,
  data,
  theme,
  onChange,
  onPublish,
  headerTitle,
  headerActions,
  viewports = VIEWPORTS,
  plugins,
  overrides,
}: PuckEditorShellProps) {
  const zoom = useZoomState();
  const actions = useMemo<Overrides['headerActions']>(
    () =>
      function HeaderActions(props) {
        const Host = headerActions;
        return (
          <>
            <ZoomControl />
            {Host ? <Host {...props} /> : props.children}
          </>
        );
      },
    [headerActions],
  );
  const merged = useMemo<Partial<Overrides>>(
    () => ({ actionBar: RequiredActionBar, ...overrides, preview: CanvasPreview, headerActions: actions }),
    [overrides, actions],
  );
  // Puck would otherwise pick the viewport closest to the window width.
  const ui = useMemo<Partial<UiState>>(() => {
    const { width, height } = viewports[0]!;
    return { viewports: { current: { width, height: height ?? 'auto' }, controlsVisible: true, options: [] } };
  }, [viewports]);

  return (
    <PageContext value={theme}>
      <ZoomContext value={zoom}>
        <Puck
          config={config}
          data={data}
          onChange={onChange}
          onPublish={onPublish}
          overrides={merged}
          plugins={plugins}
          viewports={viewports}
          ui={ui}
          iframe={IFRAME}
          headerTitle={headerTitle}
        />
      </ZoomContext>
    </PageContext>
  );
}
