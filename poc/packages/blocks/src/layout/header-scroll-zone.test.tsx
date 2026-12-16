import { VISUALLY_HIDDEN, srRules, withoutVisuallyHidden } from './css-test-utils';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_THEME, themedPage } from '@msf/block-schema';
import { buildPuckConfig } from '../config';
import { Stack } from '../primitives/stack';
import { styleOf } from '../style/style-of';
import styles from '../style/layout.module.css';

const HERE = new URL('..', import.meta.url).pathname;
const zone = (props: Record<string, unknown> = {}, editor = false) =>
  renderToStaticMarkup(<Stack id="site-header" as="header" editor={editor} {...props}>{[<a key="a" href="/">Home</a>]}</Stack>);
const classesOf = (props: Record<string, unknown>, editor = false) => styleOf('Stack', { id: 'site-header', ...props }, { editor }).className.split(' ');
const rule = (name: string) => readFileSync(join(HERE, 'style/layout.module.css'), 'utf8').match(new RegExp(`\\.${name}\\b[^{]*\\{[^}]*\\}`, 'g')) ?? [];

describe('headerScroll on the header zone', () => {
  it('treats a missing value as static: no scroll class, no attribute', () => {
    expect(classesOf({})).not.toContain(styles.headerSticky);
    expect(classesOf({})).not.toContain(styles.headerAutoHide);
    expect(zone()).not.toContain('data-header-scroll');
    expect(classesOf({ headerScroll: 'static' })).toEqual(classesOf({}));
    expect(zone({ headerScroll: 'static' })).toBe(zone());
  });

  it('puts no scroll styles on a unknown value or on any other block', () => {
    expect(classesOf({ headerScroll: 'fixed' })).toEqual(classesOf({}));
    const other = styleOf('Stack', { id: 'hero', headerScroll: 'sticky' }).className.split(' ');
    expect(other).not.toContain(styles.headerSticky);
    expect(renderToStaticMarkup(<Stack id="hero" headerScroll="sticky" />)).not.toContain('data-header-scroll');
  });

  it('sticky is pure CSS: a class that sticks to the top above the content, and no script or client code in the HTML', () => {
    expect(classesOf({ headerScroll: 'sticky' })).toContain(styles.headerSticky);
    const declarations = rule('headerSticky').join('');
    expect(declarations).toMatch(/position:\s*sticky/);
    expect(declarations).toMatch(/top:\s*0/);
    expect(declarations).toMatch(/z-index:\s*\d+/);
    const html = zone({ headerScroll: 'sticky' });
    expect(html).not.toContain('<script');
    expect(html).toContain('data-header-scroll="sticky"');
    expect(html).not.toContain('data-header-hidden');
  });

  it('keeps a link to a place on the page from landing under a header that stays on top', () => {
    const css = readFileSync(join(HERE, 'style/layout.module.css'), 'utf8');
    expect(css).toMatch(/:global\(html\):has\(\.headerSticky\)\s*\{[^}]*scroll-padding-top:\s*7rem/);
  });

  it('autoHide sticks too and hides only through the attribute, so without script the header is visible', () => {
    expect(classesOf({ headerScroll: 'autoHide' })).toEqual(expect.arrayContaining([styles.headerSticky, styles.headerAutoHide]));
    const css = readFileSync(join(HERE, 'style/layout.module.css'), 'utf8');
    expect(css).toMatch(/\[data-header-hidden=["']?true["']?\][^{]*\{[^}]*translateY\(-100%\)/);
    expect([...css.matchAll(/([^{}]+)\{[^{}]*translateY\(-100%\)/g)].every((m) => m[1]!.includes('[data-header-hidden'))).toBe(true);
    const html = zone({ headerScroll: 'autoHide' });
    expect(html).toContain('data-header-scroll="autoHide"');
    expect(html).not.toContain('data-header-hidden');
    expect(html).not.toContain('<script');
  });

  it('makes the same server HTML whatever the scroll position: it takes no input but the props', () => {
    expect(zone({ headerScroll: 'autoHide' })).toBe(zone({ headerScroll: 'autoHide' }));
  });

  it('animates the move only when the visitor accepts motion', () => {
    const css = readFileSync(join(HERE, 'style/layout.module.css'), 'utf8');
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\)\s*\{[^@]*transition:\s*transform/);
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\)\s*\{[^@]*\}\s*\}/, '');
    expect(outside).not.toMatch(/\.headerAutoHide[^{]*\{[^}]*transition/);
  });

  it('draws nothing of it in the editor: it neither sticks nor hides there', () => {
    expect(classesOf({ headerScroll: 'autoHide' }, true)).not.toContain(styles.headerAutoHide);
    expect(classesOf({ headerScroll: 'sticky' }, true)).not.toContain(styles.headerSticky);
    expect(zone({ headerScroll: 'autoHide' }, true)).not.toContain('data-header-scroll');
  });

  it('works for a hand-built header and for the ready block, because the zone reads it', () => {
    const config = buildPuckConfig({ editor: false });
    const render = (config.components as Record<string, { render: (p: Record<string, unknown>) => React.ReactElement }>).Stack!.render;
    const html = renderToStaticMarkup(render({ id: 'site-header', as: 'header', headerScroll: 'sticky', children: [] }));
    expect(html).toContain('data-header-scroll="sticky"');
  });
});

describe('the field in the panel', () => {
  it('offers the three choices in plain words', () => {
    const fields = buildPuckConfig().components.Stack!.fields as Record<string, { options: { label: string; value: string }[] }>;
    expect(fields.headerScroll!.options).toEqual([
      { label: 'Scrolls away with the page', value: 'static' },
      { label: 'Stays at the top', value: 'sticky' },
      { label: 'Hides when scrolling down, shows when scrolling up', value: 'autoHide' },
    ]);
  });
});

const squash = (body: string) => body.replace(/\s+/g, '');

describe('nothing around the header clips', () => {
  const cssFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []));

  it('has no overflow rule in the CSS of the header, the stack and the layout atoms', () => {
    for (const file of ['layout/site-header.module.css', 'primitives/stack.module.css', 'style/layout.module.css']) {
      // The visually hidden text clips only itself: it is 1px and absolute, so it holds nothing of the header.
      const source = readFileSync(join(HERE, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const css = withoutVisuallyHidden(source);
      const clipping = (css.match(/overflow(-x|-y)?\s*:\s*[^;}]+/g) ?? []).filter((d) => !/overflow-y:\s*auto/.test(d));
      expect(clipping, file).toEqual([]);
    }
  });

  it('clips the visually hidden text of the cart, so that its words, longer in some languages, never widen the page, and only with that exact rule', () => {
    const css = readFileSync(join(HERE, 'layout/site-header.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(srRules(css)).toHaveLength(1);
    expect(squash(/\{([^}]*)\}/.exec(srRules(css)[0]!)![1]!)).toBe(VISUALLY_HIDDEN);
    expect(withoutVisuallyHidden(css)).not.toContain('.sr');
  });

  it('does not exempt a changed or a second .sr rule from the overflow ban', () => {
    const changed = '.sr { position: absolute; overflow: hidden; width: 300px; }';
    expect(withoutVisuallyHidden(changed)).toBe(changed);
    const doubled = `.sr { ${VISUALLY_HIDDEN} }\n.sr { overflow: hidden; }`;
    expect(withoutVisuallyHidden(doubled)).toContain('overflow: hidden;');
  });

  it('allows overflow-y: auto only on the panel of the burger, which is inside the header', () => {
    const css = readFileSync(join(HERE, 'layout/site-header.module.css'), 'utf8');
    const owners = [...css.matchAll(/([^{}]+)\{[^}]*overflow-y:\s*auto[^}]*\}/g)].map((m) => m[1]!.trim().split(/\s+/).pop());
    expect(owners).toHaveLength(1);
    expect(owners[0]).toMatch(/panel/i);
  });

  it('has no overflow other than visible on the page wrapper that every page is drawn in', () => {
    const page = themedPage(DEFAULT_THEME).style;
    expect(Object.keys(page).filter((k) => k.toLowerCase().startsWith('overflow'))).toEqual([]);
  });

  it('has no block rule outside the header that sets overflow on the layout atoms', () => {
    const atoms = cssFiles(join(HERE, 'style')).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(atoms).not.toMatch(/overflow\s*:\s*hidden/);
  });
});
