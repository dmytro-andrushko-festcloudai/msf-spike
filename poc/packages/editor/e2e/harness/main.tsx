import { Host } from './host';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { usePuck, type Data } from '@puckeditor/core';
import { Render as RscRender } from '@puckeditor/core/rsc';
import { useMemo, useState } from 'react';
import { PuckEditorShell } from '@msf/editor';
import { blockDefinitions } from '../../../block-schema/src/index';
import { SECTION_TYPES, buildPuckConfig, sectionTree } from '../../../blocks/src/index';
import { DEFAULT_THEME, themedPage, themeFromPrimary } from '@msf/block-schema';
import { DrawerCard, SECTIONS_PANEL } from './sections-plugin';

const q = new URLSearchParams(location.search);
// `?tokens=scoped` leaves tokens.css out of the editor page, as a host that does not load it; the site reference always has it.
if (q.get('tokens') !== 'scoped' || q.get('mode') === 'site') await import('../../../blocks/src/tokens.css');
// `__tree === 'all'` stands for every section, primitive variant and legacy block; the isolation spec compares it on the site and the canvas.
let n = 0;
const nd = (type: string, props: Record<string, unknown>, children?: unknown[]) => ({ type, props: { ...props, id: `x${++n}`, ...(children ? { children } : {}) } });
function allTree() {
  const text = (variant: string) => nd('Text', { text: `Text ${variant}`, variant });
  const primitives = nd('Stack', { direction: 'column', gap: '12px', padding: '16px' }, [
    ...['h1', 'h2', 'h3', 'body', 'small'].map(text),
    ...['primary', 'secondary', 'outline'].flatMap((variant) => ['sm', 'md', 'lg'].map((size) => nd('Button', { label: `${variant} ${size}`, href: '/x', variant, size }))),
    nd('Button', { label: 'Submit', action: 'submit', variant: 'primary', size: 'md' }),
    nd('Input', { name: 'a', label: 'Text', type: 'text', placeholder: 'type here' }),
    nd('Input', { name: 'b', label: 'Email', type: 'email', required: true }),
    nd('Input', { name: 'c', label: 'Area', type: 'textarea' }),
    nd('Image', { src: '/block-assets/placeholder-square.svg', alt: 'Picture', fit: 'cover' }),
    ...['section', 'header', 'footer', 'nav', 'form', 'div'].map((as) => nd('Stack', { as, direction: 'row', gap: '8px', padding: '8px', bgColor: '#eee' }, [text('body'), nd('Button', { label: as, href: '/y' })])),
  ]);
  const legacy = Object.entries(blockDefinitions).filter(([type]) => !(SECTION_TYPES as readonly string[]).includes(type) && (blockDefinitions as any)[type].examples?.[0] && ['Header', 'Footer', 'Banner', 'RichText', 'ProductGrid', 'Faq', 'ContactForm'].includes(type)).map(([type, d]) => nd(type, (d as any).examples[0]));
  return [...legacy.filter((x) => x.type === 'Header'), ...SECTION_TYPES.flatMap((t) => sectionTree(t) as any[]), primitives, ...legacy.filter((x) => x.type !== 'Header' && x.type !== 'Footer'), ...legacy.filter((x) => x.type === 'Footer')];
}
const raw = (window as any).__tree;
const initial: Data = { content: raw === 'all' ? allTree() : raw, root: { props: {} } } as Data;
const primary = q.get('primary');
const theme = themedPage(primary ? themeFromPrimary(primary) : DEFAULT_THEME);

function ExposeApi() {
  (window as any).__api = usePuck();
  return null;
}
const LIBRARY = [
  { id: 'm1', url: '/block-assets/placeholder-16x9.svg', originalFilename: 'wide.png', alt: 'Wide picture' },
  { id: 'm2', url: '/block-assets/placeholder-square.svg', originalFilename: 'square.png' },
];
const mediaApi = {
  list: async (query?: string) => LIBRARY.filter((m) => !query || m.originalFilename.includes(query)),
  remove: async (id: string, confirmed: boolean) => {
    if (id === 'm1' && !confirmed) return { message: 'This image is used on 1 page. Delete it anyway?', usedIn: [{ title: 'Home', live: true }] };
    return { removed: true as const };
  },
  upload: async () => {
    throw new Error('Uploads are not part of this page');
  },
};
const overrides = { drawerItem: DrawerCard };
const panels = [SECTIONS_PANEL];

if (q.get('mode') === 'site') {
  const config = buildPuckConfig({ products: () => [] });
  document.getElementById('root')!.innerHTML = renderToString(<main {...theme}><RscRender config={config} data={initial} /></main>);
} else {
  function App() {
    const [data, setData] = useState<Data>(initial);
    const config = useMemo(() => buildPuckConfig({ editor: true, products: () => [], mediaApi }), []);
    return (
      <Host>
        <PuckEditorShell config={config} data={data} theme={theme} onChange={setData} headerEnd={ExposeApi} overrides={overrides} panels={panels} />
      </Host>
    );
  }
  createRoot(document.getElementById('root')!).render(<App />);
}
