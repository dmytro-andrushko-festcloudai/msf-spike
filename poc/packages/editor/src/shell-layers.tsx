'use client';

import { useMemo } from 'react';
import { Puck, createUsePuck } from '@puckeditor/core';
import { layoutPartOf } from '@msf/block-schema';
import { ICONS } from './shell-icons';
import './shell-layers.css';

const usePuck = createUsePuck();

const GLOBAL_BLOCKS = [
  { part: 'header', label: 'Header', flag: 'hideHeader' },
  { part: 'footer', label: 'Footer', flag: 'hideFooter' },
] as const;
const ROOT_ZONE = 'root:default-zone';

type Inner = { id: string; index: number; zone: string; label: string };
export type GlobalBlock = { part: (typeof GLOBAL_BLOCKS)[number]['part']; label: string; flag: string; id: string; index: number; hidden: boolean; inner?: Inner };
type Node = { type: string; props: { id: string; children?: unknown } };

const INNER = { header: { type: 'SiteHeader', label: 'Site header' }, footer: { type: 'SiteFooter', label: 'Site footer' } } as const;

/** The site's header and footer as this page has them, with the ready block inside each: Puck's own rows for these are hidden. */
export function findGlobalBlocks(content: Node[], root: { props?: unknown }): (GlobalBlock | null)[] {
  return GLOBAL_BLOCKS.map((block) => {
    const index = content.findIndex((node) => layoutPartOf(node) === block.part);
    if (index < 0) return null;
    const node = content[index]!;
    const children = Array.isArray(node.props.children) ? (node.props.children as Node[]) : [];
    const innerIndex = children.findIndex((child) => child.type === INNER[block.part].type);
    const inner = innerIndex < 0 ? undefined : { id: String(children[innerIndex]!.props.id), index: innerIndex, zone: `${node.props.id}:children`, label: INNER[block.part].label };
    return { ...block, id: String(node.props.id), index, hidden: Boolean((root.props as Record<string, unknown> | undefined)?.[block.flag]), inner };
  });
}

/** A string per block keeps the hook's selector cheap to compare. */
function useGlobalBlocks() {
  const found = usePuck((s) => JSON.stringify(findGlobalBlocks(s.appState.data.content as Node[], s.appState.data.root)));
  return useMemo(() => JSON.parse(found) as (GlobalBlock | null)[], [found]);
}

function GlobalRow({ block }: { block: GlobalBlock }) {
  const dispatch = usePuck((s) => s.dispatch);
  const root = usePuck((s) => s.appState.data.root);
  const selected = usePuck((s) => s.selectedItem?.props.id === block.id);
  const action = `${block.hidden ? 'Show' : 'Hide'} ${block.part} on this page`;

  return (
    <div className="msf-layers__global" data-selected={selected || undefined} data-hidden={block.hidden || undefined}>
      <button type="button" className="msf-layers__name" onClick={() => dispatch({ type: 'setUi', ui: { itemSelector: { index: block.index, zone: ROOT_ZONE } } })}>
        {block.label}
        <span className="msf-layers__badge">Global</span>
      </button>
      <button
        type="button"
        className="msf-shell__icon"
        data-testid={`layers:${block.part}-visibility`}
        aria-label={action}
        title={action}
        aria-pressed={!block.hidden}
        onClick={() => dispatch({ type: 'replaceRoot', root: { ...root, props: { ...root.props, [block.flag]: !block.hidden } } })}
      >
        {block.hidden ? ICONS.hidden : ICONS.visible}
      </button>
    </div>
  );
}

function InnerRow({ inner }: { inner: Inner }) {
  const dispatch = usePuck((s) => s.dispatch);
  const selected = usePuck((s) => s.selectedItem?.props.id === inner.id);

  return (
    <div className="msf-layers__inner" data-selected={selected || undefined}>
      <button type="button" className="msf-layers__inner-name" data-testid={`layers:${inner.id}`} aria-pressed={selected} onClick={() => dispatch({ type: 'setUi', ui: { itemSelector: { index: inner.index, zone: inner.zone } } })}>
        {inner.label}
      </button>
    </div>
  );
}

/** Puck's outline with the header and footer in rows of their own: Puck's rows take no extra control. */
export function Layers() {
  const [header, footer] = useGlobalBlocks();

  return (
    <div className="msf-layers">
      {header && <GlobalRow block={header} />}
      {header?.inner && <InnerRow inner={header.inner} />}
      <Puck.Outline />
      {footer && <GlobalRow block={footer} />}
      {footer?.inner && <InnerRow inner={footer.inner} />}
      <style>{[header, footer].map((block) => (block ? `.msf-layers [data-puck-layer-tree-id="${CSS.escape(block.id)}"]{display:none}` : '')).join('')}</style>
    </div>
  );
}

/** Marks the shared blocks on the canvas and fades the ones this page hides. */
export function GlobalMarks() {
  const css = useGlobalBlocks()
    .map((block) => {
      if (!block) return '';
      const target = `.msf-canvas [data-puck-component="${CSS.escape(block.id)}"]`;
      const label = block.hidden ? 'Global · Hidden on this page' : 'Global · 👁';
      return `${target}{position:relative}${block.hidden ? `${target}>*{opacity:.3}` : ''}${target}::after{content:'${label}'}`;
    })
    .join('');

  return <style>{css}</style>;
}
