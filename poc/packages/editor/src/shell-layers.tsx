'use client';

import { Puck, createUsePuck } from '@puckeditor/core';
import { layoutPartOf } from '@msf/block-schema';
import { ICONS } from './shell-icons';

const usePuck = createUsePuck();

const GLOBAL_BLOCKS = [
  { part: 'header', label: 'Header', flag: 'hideHeader' },
  { part: 'footer', label: 'Footer', flag: 'hideFooter' },
] as const;
const ROOT_ZONE = 'root:default-zone';

/** The site's header and footer as this page shows them; a string per block, so the hook's selector stays cheap to compare. */
function useGlobalBlocks() {
  const found = usePuck((s) =>
    GLOBAL_BLOCKS.map(({ part, flag }) => {
      const index = s.appState.data.content.findIndex((node) => layoutPartOf(node as { props: { id: string } }) === part);
      const hidden = Boolean((s.appState.data.root.props as Record<string, unknown> | undefined)?.[flag]);
      return index < 0 ? '' : `${index}|${hidden ? 1 : 0}|${String(s.appState.data.content[index]!.props.id)}`;
    }).join('\n'),
  ).split('\n');

  return GLOBAL_BLOCKS.map((block, i) => {
    const [index, hidden, id] = (found[i] ?? '').split('|');
    return id ? { ...block, id, index: Number(index), hidden: hidden === '1' } : null;
  });
}

type GlobalBlock = NonNullable<ReturnType<typeof useGlobalBlocks>[number]>;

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

/** Puck's outline with the header and footer in rows of their own: Puck's rows take no extra control. */
export function Layers() {
  const [header, footer] = useGlobalBlocks();

  return (
    <div className="msf-layers">
      {header && <GlobalRow block={header} />}
      <Puck.Outline />
      {footer && <GlobalRow block={footer} />}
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
