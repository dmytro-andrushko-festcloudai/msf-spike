'use client';

import { layoutPartOf } from '@msf/block-schema';
import '@puckeditor/core/puck.css';
import './canvas-tokens.css';
import './canvas-reset.css';
import './canvas.css';
import './shell.css';
import { useMemo, useState, type ReactNode } from 'react';
import { ActionBar, Puck, createUsePuck, type Config, type Data, type Overrides, type UiState, type Viewports } from '@puckeditor/core';
import { BlockIconItem, SectionCaption, iconDataUrl, OfferedItem, VIEWPORTS, paletteKey, stateOfKey } from '@msf/blocks';
import { PageContext, ZoomContext, type CanvasPage, type ZoomState } from './shell-context';
import { ShellLayout, type ShellLayoutProps } from './shell-layout';

const usePuck = createUsePuck();

export interface PuckEditorShellProps extends ShellLayoutProps {
  config: Config;
  data: Data;
  theme: CanvasPage;
  onChange?: (data: Data) => void;
  onPublish?: (data: Data) => void;
  /** The device widths; the first one is shown on open. */
  viewports?: Viewports;
  overrides?: Partial<Overrides>;
  /** `'100%'` for a host that gives the shell a box of its own height. */
  height?: string;
}

function useZoomState(): ZoomState {
  const [mode, setMode] = useState<'auto' | number>('auto');
  const [fit, setFit] = useState(1);
  return useMemo(() => ({ mode, setMode, fit, setFit, scale: mode === 'auto' ? fit : mode }), [mode, fit]);
}

// Puck only leaves Delete out of the bar; this says why.
function RequiredActionBar({ label, children, parentAction }: { label?: string; children: ReactNode; parentAction: ReactNode }) {
  const global = usePuck((s) => s.selectedItem ? layoutPartOf(s.selectedItem as { props: { id: string } }) !== undefined : false);
  const required = usePuck((s) => (s.selectedItem ? s.config.components[s.selectedItem.type]?.permissions?.delete === false : false)) || global;
  return (
    <ActionBar>
      <ActionBar.Group>
        {parentAction}
        {label && <ActionBar.Label label={label} />}
        {required && <ActionBar.Label label={global ? 'Global' : '\u{1F512} Required'} />}
      </ActionBar.Group>
      <ActionBar.Group>{children}</ActionBar.Group>
    </ActionBar>
  );
}

const IFRAME = { enabled: false } as const;

type DrawerItem = NonNullable<Overrides['drawerItem']>;

// The host may draw its own cards (the Sections tab does); the icon goes around whichever card is drawn.
export function withBlockIcon(host?: DrawerItem): DrawerItem {
  return function DrawerItemWithIcon({ name, children }) {
    const { zone, hasReady } = stateOfKey(usePuck((s) => paletteKey(s.appState.data.content as never, (s.selectedItem?.props as { id?: string } | undefined)?.id)));
    return (
      <OfferedItem name={name} zone={zone} hasReady={hasReady}>
        <BlockIconItem name={name}>{host ? host({ name, children: iconDataUrl(name) ? children : <SectionCaption name={name} /> }) : children}</BlockIconItem>
      </OfferedItem>
    );
  };
}

export function PuckEditorShell({ config, data, theme, onChange, onPublish, viewports = VIEWPORTS, overrides, height = '100dvh', ...layout }: PuckEditorShellProps) {
  const zoom = useZoomState();
  const merged = useMemo<Partial<Overrides>>(() => ({ actionBar: RequiredActionBar, ...overrides, drawerItem: withBlockIcon(overrides?.drawerItem) }), [overrides]);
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
          viewports={viewports}
          ui={ui}
          iframe={IFRAME}
          height={height}
        >
          <ShellLayout {...layout} />
        </Puck>
      </ZoomContext>
    </PageContext>
  );
}
