'use client';

import {
  useContext,
  useLayoutEffect,
  useState,
  type ButtonHTMLAttributes,
  type ComponentType,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Puck, createUsePuck, useGetPuck } from '@puckeditor/core';
import { Breadcrumbs } from '@msf/editor-ui';
import { DEVICES, DEVICE_WIDTHS, PaletteNote, blockNotices, deviceOfWidth, paletteKey, stateOfKey, type Device } from '@msf/blocks';
import { pathToBlock } from './breadcrumb-trail';
import { fitScale, ZOOM_STEPS } from './canvas-zoom';
import { ICONS } from './shell-icons';
import { PageContext, ZoomContext, type CanvasPage } from './shell-context';
import { GlobalMarks, Layers } from './shell-layers';
import { PanelResizer, useBodyWidth, usePanelWidth, type PanelWidth } from './panel-resizer';
import { LEFT_PANEL, RIGHT_PANEL, maxPanelWidth } from './panel-size';

const usePuck = createUsePuck();

const DEVICE_NAMES: Record<Device, string> = { desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile' };
const STAGE_PADDING = 16;

/** A host's own tab of the left rail, between Add and Outline. */
export interface ShellPanel {
  name: string;
  label: string;
  icon: ReactNode;
  render: () => ReactElement;
}

export interface ShellLayoutProps {
  /** Rendered inside Puck, so these may use Puck's hooks. Keep their identity stable: a new one remounts them. */
  headerStart?: ComponentType;
  /** The page's actions, apart from the canvas controls. */
  headerEnd?: ComponentType;
  toolbarStart?: ComponentType;
  toolbarCenter?: ComponentType;
  panels?: ShellPanel[];
  /** Shown in the address bar of the frame around the canvas. */
  path?: string;
  /** For a host that has the page's actions itself: it replaces the action bar and renders nothing. */
  controller?: ComponentType;
  /** What the toolbar's “Add” does instead of opening the blocks panel, which stays on the rail. */
  onAdd?: () => void;
}

/** Puck does not size the canvas without an iframe, so the wrapper takes the current viewport width itself: a device wider than the panel keeps that layout width (the container queries see it) and is scaled down as a picture. */
export function canvasPageStyle(page: CanvasPage, width: number | string | undefined): CSSProperties {
  return { ...page.style, width: typeof width === 'number' ? width : '100%', marginInline: 'auto' };
}

function IconButton({ label, children, ...props }: { label: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="msf-shell__icon" aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}

function useDeviceSwitch() {
  const width = usePuck((s) => s.appState.ui.viewports.current.width);
  const dispatch = usePuck((s) => s.dispatch);
  return {
    device: deviceOfWidth(width),
    setDevice: (device: Device) =>
      dispatch({
        type: 'setUi',
        ui: (previous) => ({ viewports: { ...previous.viewports, current: { width: DEVICE_WIDTHS[device], height: 'auto' } } }),
      }),
  };
}

function HistoryButtons() {
  const back = usePuck((s) => s.history.back);
  const forward = usePuck((s) => s.history.forward);
  const hasPast = usePuck((s) => s.history.hasPast);
  const hasFuture = usePuck((s) => s.history.hasFuture);
  return (
    <div className="msf-shell__group">
      <IconButton label="Undo" disabled={!hasPast} onClick={() => back()}>
        {ICONS.undo}
      </IconButton>
      <IconButton label="Redo" disabled={!hasFuture} onClick={() => forward()}>
        {ICONS.redo}
      </IconButton>
    </div>
  );
}

function DeviceButtons() {
  const { device, setDevice } = useDeviceSwitch();
  return (
    <div className="msf-shell__group" role="group" aria-label="Device">
      {DEVICES.map((d) => (
        <IconButton key={d} label={DEVICE_NAMES[d]} data-testid={`device:${d}`} aria-pressed={device === d} onClick={() => setDevice(d)}>
          {ICONS[d]}
        </IconButton>
      ))}
    </div>
  );
}

function ZoomSelect() {
  const { mode, setMode, fit } = useContext(ZoomContext)!;
  return (
    <select
      className="msf-shell__select"
      data-testid="zoom:select"
      aria-label="Canvas zoom"
      value={String(mode)}
      onChange={(e) => setMode(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
    >
      <option value="auto">{`Fit (${Math.round(fit * 100)}%)`}</option>
      {ZOOM_STEPS.map((step) => (
        <option key={step} value={String(step)}>{`${Math.round(step * 100)}%`}</option>
      ))}
    </select>
  );
}

/** The browser-like frame: it takes the width of the scaled device, the stage around it measures what fits. */
function CanvasFrame({ path }: { path?: string }) {
  const page = useContext(PageContext)!;
  const { scale, setMode, setFit } = useContext(ZoomContext)!;
  const width = usePuck((s) => s.appState.ui.viewports.current.width);
  const dispatch = usePuck((s) => s.dispatch);
  const deviceWidth = typeof width === 'number' ? width : undefined;
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [scroll, setScroll] = useState<HTMLDivElement | null>(null);
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null);
  const [layoutHeight, setLayoutHeight] = useState(0);
  const [scrollbar, setScrollbar] = useState(0);

  // Puck also resets its own zoom to auto when the viewport changes.
  useLayoutEffect(() => setMode('auto'), [width, setMode]);

  useLayoutEffect(() => {
    if (!stage || !scroll || !canvas) return;
    const measure = () => {
      const gutter = scroll.offsetWidth - scroll.clientWidth;
      setScrollbar(gutter);
      setFit(fitScale(stage.clientWidth - 2 * STAGE_PADDING - gutter, deviceWidth));
      setLayoutHeight(canvas.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [stage, scroll, canvas, deviceWidth, setFit]);

  const deselect = (event: MouseEvent) => {
    if (event.target === event.currentTarget) dispatch({ type: 'setUi', ui: { itemSelector: null } });
  };
  const scaled = deviceWidth === undefined ? undefined : deviceWidth * scale;

  return (
    <main ref={setStage} className="msf-shell__stage" onClick={deselect}>
      <GlobalMarks />
      <div className="msf-shell__frame" style={{ width: scaled === undefined ? '100%' : scaled + scrollbar }}>
        <div className="msf-shell__browser">
          <span className="msf-shell__dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="msf-shell__path" data-testid="browser:path">
            {path}
          </span>
        </div>
        <div ref={setScroll} className="msf-shell__scroll">
          <div
            className="msf-zoom"
            data-testid="canvas-zoom"
            data-scale={scale}
            style={{ width: scaled ?? '100%', height: layoutHeight ? layoutHeight * scale : undefined }}
          >
            <div ref={setCanvas} translate="no" className={`${page.className} msf-canvas`} style={{ ...canvasPageStyle(page, width), '--msf-zoom': scale } as CSSProperties}>
              <Puck.Preview />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

const selectedId = (s: { selectedItem?: { props?: unknown } | null }) => (s.selectedItem?.props as { id?: string } | undefined)?.id;

/** Why the ready header or footer is not offered, above the tiles. */
function AddNote() {
  const key = usePuck((s) => paletteKey(s.appState.data.content as never, selectedId(s)));
  return <PaletteNote state={stateOfKey(key)} className="msf-shell__note" />;
}

/** What is wrong with the selected block, in the words of the page rules, so a misplaced header is not found only when saving. */
function BlockProblems() {
  const joined = usePuck((s) => {
    const id = selectedId(s);
    return id === undefined ? '' : (blockNotices(s.appState.data.content as never).get(id) ?? []).join('\n');
  });
  if (joined === '') return null;
  return (
    <div className="msf-shell__problems" role="alert" data-testid="block-problems">
      {joined.split('\n').map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}

/** Page > parents > the selected block; a parent is a link that selects it, and Page clears the selection. */
function InspectorTrail() {
  const getPuck = useGetPuck();
  const content = usePuck((s) => s.appState.data.content) as unknown as readonly unknown[];
  const id = usePuck(selectedId);
  const labels = usePuck((s) => s.config.components);
  const labelOf = (type: string) => labels[type]?.label ?? type;
  const select = (target: string | null) => {
    const { dispatch, getSelectorForId } = getPuck();
    dispatch({ type: 'setUi', ui: { itemSelector: target === null ? null : (getSelectorForId(target) ?? null) } });
  };
  const blocks = id === undefined ? [] : pathToBlock(content, id, labelOf);
  const trail = [
    { id: 'page', label: 'Page', ...(blocks.length > 0 ? { onSelect: () => select(null) } : {}) },
    ...blocks.map((step, index) => ({ id: step.id, label: step.label, ...(index < blocks.length - 1 ? { onSelect: () => select(step.id) } : {}) })),
  ];
  return <Breadcrumbs label="Where you are in the page" trail={trail} />;
}

function Inspector({ onClose, panel }: { onClose: () => void; panel: PanelWidth }) {
  return (
    <aside className="msf-shell__inspector" style={{ width: panel.width }}>
      <PanelResizer side="right" label="Resize properties panel" limits={RIGHT_PANEL} panel={panel} testId="resize:right" />
      <div className="msf-shell__panel-head msf-shell__panel-head--trail">
        <InspectorTrail />
        <IconButton label="Hide inspector" onClick={onClose}>
          {ICONS.close}
        </IconButton>
      </div>
      <div className="msf-shell__panel-body">
        <BlockProblems />
        <Puck.Fields />
      </div>
    </aside>
  );
}

export function ShellLayout({ headerStart: Start, headerEnd: End, toolbarStart: ToolbarStart, toolbarCenter: Center, controller: Controller, onAdd, panels = [], path }: ShellLayoutProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [inspector, setInspector] = useState(true);
  const tabs: ShellPanel[] = [
    {
      name: 'add',
      label: 'Add',
      icon: ICONS.add,
      render: () => (
        <div className="msf-shell__components">
          <AddNote />
          <Puck.Components />
        </div>
      ),
    },
    ...panels,
    { name: 'outline', label: 'Layers', icon: ICONS.outline, render: () => <Layers /> },
  ];
  const active = tabs.find((tab) => tab.name === open);
  const body = useBodyWidth();
  const leftCeiling = maxPanelWidth(LEFT_PANEL, body.width, inspector ? RIGHT_PANEL.min : 0);
  const left = usePanelWidth('left', LEFT_PANEL, leftCeiling);
  const rightCeiling = maxPanelWidth(RIGHT_PANEL, body.width, active ? left.width : 0);
  const right = usePanelWidth('right', RIGHT_PANEL, rightCeiling);
  const toggle = (name: string) => setOpen((current) => (current === name ? null : name));

  return (
    <div className="msf-shell">
      {Controller ? (
        <Controller />
      ) : (
        <header className="msf-shell__bar">
          <div className="msf-shell__start">{Start && <Start />}</div>
          <div className="msf-shell__end">{End && <End />}</div>
        </header>
      )}
      <div className="msf-shell__toolbar" role="toolbar" aria-label="Canvas controls">
        <div className="msf-shell__start">
          {ToolbarStart && <ToolbarStart />}
          <button type="button" className="msf-shell__add" aria-expanded={onAdd ? undefined : open === 'add'} onClick={onAdd ?? (() => toggle('add'))}>
            {ICONS.add}
            Add
          </button>
        </div>
        <div className="msf-shell__center">
          {Center && <Center />}
          <ZoomSelect />
        </div>
        <div className="msf-shell__end">
          <HistoryButtons />
          <DeviceButtons />
        </div>
      </div>
      <div ref={body.ref} className="msf-shell__body">
        <nav className="msf-shell__rail" aria-label="Editor panels">
          {tabs.map((tab) => (
            <IconButton key={tab.name} label={tab.label} data-testid={`rail:${tab.name}`} aria-pressed={open === tab.name} onClick={() => toggle(tab.name)}>
              {tab.icon}
            </IconButton>
          ))}
        </nav>
        {active && (
          <section className="msf-shell__drawer" aria-label={active.label} style={{ width: left.width }}>
            <PanelResizer side="left" label="Resize side panel" limits={LEFT_PANEL} panel={left} testId="resize:left" />
            <div className="msf-shell__panel-head">
              <span>{active.label}</span>
              <IconButton label="Close panel" onClick={() => setOpen(null)}>
                {ICONS.close}
              </IconButton>
            </div>
            <div className="msf-shell__panel-body">{active.render()}</div>
          </section>
        )}
        <CanvasFrame path={path} />
        {inspector ? (
          <Inspector onClose={() => setInspector(false)} panel={right} />
        ) : (
          <div className="msf-shell__reopen">
            <IconButton label="Show inspector" onClick={() => setInspector(true)}>
              {ICONS.inspector}
            </IconButton>
          </div>
        )}
      </div>
    </div>
  );
}
