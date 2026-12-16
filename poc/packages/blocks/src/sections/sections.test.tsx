import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { Render } from '@puckeditor/core/rsc';
import { ALL_BLOCK_TYPES, isStockUrl, PRIMITIVE_TYPES, SECTION_TYPES, blockDefinitions, isSafeHrefValue, parseCustomCss, validatePage, walkNodes, type PageNode } from '@msf/block-schema';
import { buildPuckConfig } from '../config';
import { regenerateIds, sectionTree } from './index';

const page = (content: PageNode[]) => ({ content, root: { props: {} } });
const ids = (nodes: PageNode[]) => {
  const out: string[] = [];
  walkNodes(nodes, (n) => out.push(n.props.id));
  return out;
};
const all = (nodes: PageNode[]) => {
  const out: { node: PageNode; depth: number }[] = [];
  walkNodes(nodes, (node, info) => out.push({ node, depth: info.depth }));
  return out;
};

describe.each(SECTION_TYPES)('%s', (type) => {
  it('shows only shared stock pictures, never a grey placeholder', () => {
    const sources = all(sectionTree(type)).flatMap(({ node }) => [(node.props as Record<string, unknown>).src, (node.props as Record<string, unknown>).backgroundImage].filter((v) => typeof v === 'string'));
    for (const src of sources) {
      expect(isStockUrl(src), String(src)).toBe(true);
      expect(String(src)).not.toContain('placeholder');
    }
  });

  it('validates as page content with unique ids', () => {
    const tree = sectionTree(type);
    expect(tree).toHaveLength(1);
    expect(tree[0]!.type).toBe(type);
    expect(tree[0]!.props.as).toBe('section');
    const r = validatePage(page(tree));
    expect(r.ok ? [] : r.issues).toEqual([]);
    expect(new Set(ids(tree)).size).toBe(ids(tree).length);
  });

  it('stays within 60 nodes and depth 6, with safe links, theme colours and no script', () => {
    const nodes = all(sectionTree(type));
    expect(nodes.length).toBeLessThanOrEqual(60);
    expect(Math.max(...nodes.map((n) => n.depth))).toBeLessThanOrEqual(6);
    const json = JSON.stringify(sectionTree(type));
    expect(json).not.toMatch(/<script/i);
    for (const { node } of nodes) {
      const p = node.props as Record<string, unknown>;
      for (const k of ['href', 'src']) if (k in p) expect(isSafeHrefValue(p[k])).toBe(true);
      for (const k of ['bgColor', 'borderColor', 'color']) if (k in p) expect(p[k]).toMatch(/^var\(--color-[a-z0-9-]+\)$/);
    }
  });

  it('gives disjoint ids on every call', () => {
    const a = new Set(ids(sectionTree(type)));
    expect(ids(sectionTree(type)).some((id) => a.has(id))).toBe(false);
  });

  it('has a catalog component in the Puck config with the tree as defaultProps, without ids', () => {
    const c = buildPuckConfig({ products: () => [] }).components as Record<string, any>;
    expect(c[type]).toBeDefined();
    expect(c[type].defaultProps.as).toBe('section');
    expect(JSON.stringify(c[type].defaultProps)).not.toContain('"id"');
    expect(c[type].defaultProps.children).toHaveLength(sectionTree(type)[0]!.props.children ? (sectionTree(type)[0]!.props.children as unknown[]).length : 0);
  });

  it('is registered with its definition', () => {
    expect(ALL_BLOCK_TYPES).toContain(type);
    expect(blockDefinitions[type].category).toBe('sections');
  });
});

describe('section contents', () => {
  it('HeroSection is a coloured section with light text and a Button with a safe href', () => {
    const nodes = all(sectionTree('HeroSection')).map((n) => n.node);
    expect(nodes[0]!.props.bgColor).toBe('var(--color-primary-default)');
    expect(nodes.filter((n) => n.type === 'Text').every((n) => n.props.color === 'var(--color-on-primary)')).toBe(true);
    expect(nodes.find((n) => n.type === 'Button')!.props.href).toSatisfy(isSafeHrefValue);
    expect(nodes.filter((n) => n.type === 'Text').map((n) => n.props.variant)).toEqual(['h1', 'body']);
  });

  it('HeroSection centres its text and gives the button a page-coloured fill', () => {
    const nodes = all(sectionTree('HeroSection')).map((n) => n.node);
    expect(nodes.filter((n) => n.type === 'Text').every((n) => n.props.align === 'center' && n.props.widthMode === 'fill')).toBe(true);
    const inner = nodes.find((n) => n.type === 'Stack')!;
    expect(inner.props).toMatchObject({ widthMode: 'fill', horizontalAlign: 'center' });
    expect(inner.props.maxWidth).toBeUndefined();
    const button = nodes.find((n) => n.type === 'Button')!;
    expect(button.props.bgColor).toBe('var(--color-bg)');
    expect(button.props.customCss).toBe('color: var(--color-text);');
  });

  it('FeaturesSection has three cards; SplitSection goes to a column on mobile', () => {
    const f = all(sectionTree('FeaturesSection')).map((n) => n.node);
    expect(f.filter((n) => n.type === 'Image')).toHaveLength(3);
    const s = all(sectionTree('SplitSection')).map((n) => n.node);
    expect(s.some((n) => (n.props.adaptive as any)?.mobile?.direction === 'column')).toBe(true);
  });
});

describe('regenerateIds', () => {
  const tree = () => sectionTree('FeaturesSection');
  const shape = (nodes: PageNode[]): unknown => nodes.map((n) => [n.type, Object.keys(n.props).sort(), shape((n.props.children as PageNode[]) ?? [])]);

  it('keeps the structure and replaces every id, nested ones included', () => {
    const before = tree();
    const after = regenerateIds(before);
    expect(shape(after)).toEqual(shape(before));
    expect(ids(after)).toHaveLength(ids(before).length);
    const old = new Set(ids(before));
    expect(ids(after).some((id) => old.has(id))).toBe(false);
  });

  it('is deterministic with a generator and does not mutate the input', () => {
    const before = tree();
    const snapshot = JSON.stringify(before);
    const gen = () => {
      let i = 0;
      return () => `x${++i}`;
    };
    expect(JSON.stringify(regenerateIds(before, gen()))).toBe(JSON.stringify(regenerateIds(before, gen())));
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(ids(regenerateIds(before, gen()))[0]).toBe('x1');
  });

  it('never issues an id from `taken` or a repeated one', () => {
    const seq = ['a', 'a', 'b', 'taken', 'c', 'b', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x'];
    let i = 0;
    const out = ids(regenerateIds(tree(), () => seq[i++] ?? `z${i++}`, ['taken']));
    expect(out).not.toContain('taken');
    expect(new Set(out).size).toBe(out.length);
  });
});

describe('inserting the same section twice', () => {
  it('validates and renders with distinct b-<id> classes', () => {
    const content = [...sectionTree('HeroSection'), ...sectionTree('HeroSection')];
    for (const n of content) n.props.customCss = '& { padding: 4px }';
    expect(validatePage(page(content)).ok).toBe(true);
    const config = buildPuckConfig({ products: () => [] });
    const html = renderToString(<Render config={config} data={page(content) as never} />);
    const classes = [...html.matchAll(/b-([A-Za-z0-9_-]+)/g)].map((m) => m[1]!);
    const withCss = all(content).filter((n) => typeof n.node.props.customCss === 'string').map((n) => n.node.props.id);
    expect(withCss).toHaveLength(4);
    for (const id of withCss) expect(classes).toContain(id);
    expect(new Set(classes).size).toBeGreaterThanOrEqual(withCss.length);
    expect(html).toContain('Welcome to our store');
  });

  it('a duplicate id is still caught when sections are pasted without regeneration', () => {
    const one = sectionTree('CtaSection');
    expect(validatePage(page([...one, ...one])).ok).toBe(false);
  });
});

describe('editor and site agree', () => {
  it.each(SECTION_TYPES)('%s customCss has no top-level display, position or transform', (type) => {
    for (const { node } of all(sectionTree(type))) {
      const css = node.props.customCss;
      if (typeof css !== 'string') continue;
      for (const rule of parseCustomCss(css).rules) {
        if (rule.selector !== '&') continue;
        expect(rule.declarations.map((d) => d.prop).filter((p) => ['display', 'position', 'transform'].includes(p))).toEqual([]);
      }
    }
  });

  it('every internal src and href is a page path or an existing file under public/', () => {
    const pages = new Set(['/', '/catalog', '/contacts', '/about']);
    const publicDir = fileURLToPath(new URL('../../../../apps/storefront/public', import.meta.url));
    for (const type of SECTION_TYPES) {
      for (const { node } of all(sectionTree(type))) {
        for (const key of ['src', 'href'] as const) {
          const v = node.props[key];
          if (typeof v !== 'string' || !v.startsWith('/')) continue;
          const ok = key === 'href' ? pages.has(v) : existsSync(publicDir + v);
          expect([type, key, v, ok]).toEqual([type, key, v, true]);
        }
      }
    }
  });
});

describe('built from the palette', () => {
  it.each(SECTION_TYPES)('%s has a section at the root and only primitives below it', (type) => {
    const [root, ...below] = all(sectionTree(type)).map((n) => n.node);
    expect(root!.type).toBe(type);
    for (const n of below) expect(PRIMITIVE_TYPES as readonly string[], `${type} contains ${n.type}`).toContain(n.type);
  });

  it.each(SECTION_TYPES)('%s renders on the server with its text and no error', (type) => {
    const tree = sectionTree(type);
    const html = renderToString(<Render config={buildPuckConfig({ products: () => [] })} data={page(tree) as never} />);
    expect(html).not.toMatch(/No configuration|undefined|\[object/);
    const texts: string[] = [];
    walkNodes(tree, (n) => typeof n.props.text === 'string' && texts.push(n.props.text as string));
    for (const text of texts) expect(html).toContain(text);
  });

  it.each(['FeaturesSection', 'HeroSection', 'CtaSection', 'SplitSection', 'TextSection', 'ContactSection'] as const)('%s has the same safe shape after a save and a read', (type) => {
    const r = validatePage(page(sectionTree(type)));
    expect(r.ok && r.data.content).toEqual(sectionTree(type).map((n) => expect.objectContaining({ type: n.type })));
  });
});

describe('phones and tablets', () => {
  const pad = (n: PageNode) => (n.props as { padding?: string }).padding;
  const mobilePad = (n: PageNode) => (n.props.adaptive as { mobile?: { padding?: string } } | undefined)?.mobile?.padding;
  const vertical = (v: string | undefined) => Number.parseFloat((v ?? '0').split(' ')[0]!);

  it.each(['HeroSection', 'CtaSection', 'SplitSection', 'FeaturesSection', 'TextSection', 'ContactSection'] as const)('%s has less vertical padding on a phone than on a desktop', (type) => {
    const root = sectionTree(type)[0]!;
    expect(mobilePad(root), type).toBeDefined();
    expect(vertical(mobilePad(root))).toBeLessThan(vertical(pad(root)));
  });

  it('FeaturesSection puts its cards in a Grid: three columns, two on a tablet, one on a phone', () => {
    const grid = all(sectionTree('FeaturesSection')).map((n) => n.node).find((n) => n.type === 'Grid')!;
    expect(grid.props).toMatchObject({ widthMode: 'fill', columns: 3, adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } } });
    expect((grid.props.children as PageNode[]).map((c) => c.type)).toEqual(['Stack', 'Stack', 'Stack']);
  });

  it('keeps long words from widening a phone screen', () => {
    for (const type of SECTION_TYPES) for (const { node } of all(sectionTree(type))) {
      if (node.type === 'Text') expect(node.props.widthMode, `${type} text`).toBe('fill');
    }
  });
});
