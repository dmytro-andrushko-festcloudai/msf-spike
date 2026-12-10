'use client';

import '@puckeditor/core/puck.css';
import './canvas-tokens.css';
import './canvas-reset.css';
import './canvas.css';
import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from 'react';
import { Puck, createUsePuck, type Config, type Data, type Overrides, type Plugin, type UiState, type Viewports } from '@puckeditor/core';
import { VIEWPORTS } from '@msf/blocks';

const usePuck = createUsePuck();

/** The class and inline style the page is rendered in everywhere: the result of the host's `themedPage(theme)`. */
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

/** Puck does not size the canvas without an iframe, so the wrapper takes the current viewport width itself. */
export function canvasPageStyle(page: CanvasPage, width: number | string | undefined): CSSProperties {
  return { ...page.style, width: typeof width === 'number' ? width : '100%', marginInline: 'auto' };
}

const PageContext = createContext<CanvasPage>({ className: '', style: {} });

function CanvasPreview({ children }: { children?: ReactNode }) {
  const page = useContext(PageContext);
  const width = usePuck((s) => s.appState.ui.viewports.current.width);
  return (
    <div className={`${page.className} msf-canvas`} style={canvasPageStyle(page, width)}>
      {children}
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
  const merged = useMemo<Partial<Overrides>>(
    () => ({ ...overrides, preview: CanvasPreview, ...(headerActions ? { headerActions } : {}) }),
    [overrides, headerActions],
  );
  // Puck would otherwise pick the viewport closest to the window width.
  const ui = useMemo<Partial<UiState>>(() => {
    const first = viewports[0];
    return { viewports: { current: { width: first?.width ?? 1280, height: first?.height ?? 'auto' }, controlsVisible: true, options: [] } };
  }, [viewports]);

  return (
    <PageContext value={theme}>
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
    </PageContext>
  );
}
