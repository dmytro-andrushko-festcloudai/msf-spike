import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BREAKPOINTS } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { styleOf, effectiveProps } from './style-of';
import styles from './layout.module.css';
import type { StyleAtom as StyleAtomT } from './style-of';

const cls = (...keys: string[]) => keys.map((k) => styles[k]);
const classes = (r: { className: string }) => r.className.split(' ');
const css = (r: { atoms: { css: string }[] }) => r.atoms.map((a) => a.css).join('\n');
const atomFor = (r: { atoms: { css: string }[] }, decl: string) => r.atoms.find((a) => a.css.includes(`{${decl}}`));
const T = '@container msf (max-width: 1024px){';
const M = '@container msf (max-width: 640px){';

describe('styleOf atoms', () => {
  it('(a) emits longhand properties only', () => {
    const r = styleOf('Text', { id: 'a', text: 'x', padding: '24px', margin: '4px 8px' });
    const out = css(r);
    for (const side of ['top', 'right', 'bottom', 'left']) {
      expect(out).toContain(`{padding-${side}:24px}`);
      expect(out).toContain(`{margin-${side}:${side === 'top' || side === 'bottom' ? '4px' : '8px'}}`);
    }
    expect(out).not.toMatch(/[{;](padding|margin|border|gap|flex|background|outline):/);
    expect(r.atoms).toHaveLength(8);
  });

  it('expands 1 to 4 value spacing like CSS', () => {
    const r3 = css(styleOf('Text', { id: 'a', text: 'x', padding: '1px 2px 3px' }));
    expect(r3).toContain('{padding-top:1px}');
    expect(r3).toContain('{padding-right:2px}');
    expect(r3).toContain('{padding-bottom:3px}');
    expect(r3).toContain('{padding-left:2px}');
    const r4 = css(styleOf('Text', { id: 'a', text: 'x', padding: '1px 2px 3px 4px' }));
    expect(r4).toContain('{padding-left:4px}');
  });

  it('(b) the same value on two nodes gives identical hrefs and classes', () => {
    const a = styleOf('Text', { id: 'a', text: 'x', padding: '24px' });
    const b = styleOf('Button', { id: 'b', label: 'y', padding: '24px' });
    expect(a.atoms.map((x) => x.href)).toEqual(b.atoms.map((x) => x.href));
    for (const atom of a.atoms) {
      expect(atom.href).toMatch(/^a-[0-9a-z]+$/);
      expect(classes(a)).toContain(atom.href);
      expect(atom.css.startsWith(`.${atom.href}.${atom.href}{`)).toBe(true);
    }
  });

  it('(d) tablet and mobile layers use specificity inside literal media queries', () => {
    const r = styleOf('Text', {
      id: 'a',
      text: 'x',
      padding: '1px',
      adaptive: { tablet: { padding: '2px' }, mobile: { padding: '3px' } },
    });
    const top = r.atoms.filter((a) => a.css.includes('padding-top'));
    expect(top).toHaveLength(3);
    const [d, t, m] = top as [StyleAtomT, StyleAtomT, StyleAtomT];
    expect(d.css).toBe(`.${d.href}.${d.href}{padding-top:1px}`);
    expect(t.css).toBe(`${T}.${t.href}.${t.href}.${t.href}{padding-top:2px}}`);
    expect(m.css).toBe(`${M}.${m.href}.${m.href}.${m.href}.${m.href}{padding-top:3px}}`);
    expect(new Set([d.href, t.href, m.href]).size).toBe(3);
    expect(css(r)).not.toContain('custom-media');
    expect(css(r)).not.toContain('--mobile');
  });

  it('does not repeat a value that the previous layer already sets', () => {
    const r = styleOf('Text', { id: 'a', text: 'x', padding: '1px', adaptive: { tablet: { padding: '1px' } } });
    expect(r.atoms).toHaveLength(4);
  });

  it('(e) hidden gives display:none and visible again is restored by the cascade', () => {
    const r = styleOf('Text', { id: 'a', text: 'x', hidden: true });
    expect(r.atoms.map((a) => a.css)).toEqual([expect.stringMatching(/^(\.a-[0-9a-z]+){2}\{display:none\}$/)]);

    const back = styleOf('Text', {
      id: 'a',
      text: 'x',
      adaptive: { tablet: { hidden: true }, mobile: { hidden: false } },
    });
    expect(back.atoms).toHaveLength(2);
    expect(back.atoms[0]!.css).toMatch(/^@container msf \(max-width: 1024px\)\{(\.a-[0-9a-z]+){3}\{display:none\}\}$/);
    expect(back.atoms[1]!.css).toMatch(/^@container msf \(max-width: 640px\)\{(\.a-[0-9a-z]+){4}\{display:block\}\}$/);
  });

  it('restores a Stack to flex, not block', () => {
    const r = styleOf('Stack', { id: 'a', children: [], hidden: true, adaptive: { mobile: { hidden: false } } });
    expect(css(r)).toContain('{display:flex}');
  });

  it('a Grid gives every device its own column template and skips repeats', () => {
    const r = styleOf('Grid', { id: 'g', children: [], columns: 3, adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } } });
    expect(atomFor(r, 'grid-template-columns:repeat(3, minmax(0, 1fr))')).toBeDefined();
    expect(atomFor(r, 'grid-template-columns:repeat(2, minmax(0, 1fr))')!.css.startsWith(T)).toBe(true);
    expect(atomFor(r, 'grid-template-columns:repeat(1, minmax(0, 1fr))')!.css.startsWith(M)).toBe(true);
    const same = styleOf('Grid', { id: 'g', children: [], columns: 3, adaptive: { mobile: { columns: 3 } } });
    expect(css(same).match(/grid-template-columns/g)).toHaveLength(1);
  });

  it('a Carousel carries how many slides are visible and the gap as variables, per device', () => {
    const r = styleOf('Carousel', { id: 'c', children: [], slidesPerView: 3, gap: '16px', adaptive: { tablet: { slidesPerView: 2 }, mobile: { slidesPerView: 1 } } });
    expect(atomFor(r, '--msf-slides:3')).toBeDefined();
    expect(atomFor(r, '--msf-slides:2')!.css.startsWith(T)).toBe(true);
    expect(atomFor(r, '--msf-slides:1')!.css.startsWith(M)).toBe(true);
    expect(atomFor(r, '--msf-gap:16px')).toBeDefined();
  });

  it('a Carousel ignores a number of slides outside 1 to 6', () => {
    expect(css(styleOf('Carousel', { id: 'c', children: [], slidesPerView: 7 }))).not.toContain('--msf-slides');
  });

  it('a Grid ignores columns outside 1 to 12 and restores to grid, not block', () => {
    expect(css(styleOf('Grid', { id: 'g', children: [], columns: 13 }))).not.toContain('grid-template-columns');
    expect(css(styleOf('Grid', { id: 'g', children: [], hidden: true, adaptive: { mobile: { hidden: false } } }))).toContain('{display:grid}');
  });

  describe('background image', () => {
    const IMG = '/media/t/websites/s/a1.png';
    const bg = (props: object) => styleOf('Stack', { id: 'a', children: [], ...props });

    it('puts the library image behind the block as url("...") covering it, composed here and nowhere else', () => {
      const out = css(bg({ backgroundImage: IMG }));
      expect(out).toContain(`{background-image:url("${IMG}")}`);
      expect(out).toContain('{background-size:cover}');
      expect(out).toContain('{background-position:center}');
    });

    it('lays the overlay colour over the image as a gradient of one colour', () => {
      expect(css(bg({ backgroundImage: IMG, overlay: 'rgba(0, 0, 0, 0.4)' }))).toContain(
        `{background-image:linear-gradient(rgba(0, 0, 0, 0.4), rgba(0, 0, 0, 0.4)), url("${IMG}")}`,
      );
    });

    it('draws the image from the storefront when the editor lives on another origin', () => {
      const out = styleOf('Stack', { id: 'a', children: [], backgroundImage: IMG, overlay: '#000000' }, { editor: true, mediaBase: 'https://shop.example.com' }).atoms.map((x) => x.css).join('');
      expect(out).toContain(`url("https://shop.example.com${IMG}")`);
    });

    it('ignores a base that is not a plain origin', () => {
      const out = styleOf('Stack', { id: 'a', children: [], backgroundImage: IMG }, { editor: true, mediaBase: 'x");color:red;("' }).atoms.map((x) => x.css).join('');
      expect(out).toContain(`url("${IMG}")`);
      expect(out).not.toContain('color:red');
    });

    it('adds nothing for an overlay without an image', () => {
      expect(css(bg({ overlay: '#000000' }))).not.toContain('background');
    });

    it.each(['url(x)', 'https://evil.com/a.png', '"); x: url("', '/media/t/websites/s/a.png");color:red;("', 'javascript:alert(1)', '//evil.com/a.png'])(
      'drops the image %j, so nothing of it reaches a stylesheet',
      (backgroundImage) => {
        const out = css(bg({ backgroundImage, overlay: '#000000' }));
        expect(out).not.toContain('background-image');
        expect(out).not.toContain('url(');
        expect(out).not.toContain('evil');
      },
    );

    it('drops an overlay that is not a colour and keeps the image', () => {
      const out = css(bg({ backgroundImage: IMG, overlay: 'red; x: y' }));
      expect(out).toContain(`{background-image:url("${IMG}")}`);
      expect(out).not.toContain('gradient');
    });

    it('is the same on every device: a device cannot override it', () => {
      const out = css(bg({ backgroundImage: IMG, adaptive: { mobile: { backgroundImage: '/media/t/websites/s/b2.png' } } }));
      expect(out).not.toContain('b2.png');
    });
  });

  it('(f) fixed width gives the static class plus a width atom; other modes ignore width', () => {
    const r = styleOf('Image', { id: 'a', src: '/x.png', alt: '', widthMode: 'fixed', width: '320px' });
    expect(classes(r)).toContain(styles.wFixed);
    expect(atomFor(r, 'width:320px')).toBeDefined();
    const fill = styleOf('Image', { id: 'a', src: '/x.png', alt: '', widthMode: 'fill', width: '320px' });
    expect(classes(fill)).toContain(styles.wFill);
    expect(css(fill)).not.toContain('width:320px');
  });

  it('resets the width when a later layer leaves the fixed mode', () => {
    const r = styleOf('Text', {
      id: 'a',
      text: 'x',
      widthMode: 'fixed',
      width: '100px',
      adaptive: { mobile: { widthMode: 'fill' } },
    });
    expect(r.atoms.map((a) => a.css).join('')).toMatch(/\{width:100px\}.*\{width:auto\}/);
  });

  it('maps min and max sizes', () => {
    const r = styleOf('Text', { id: 'a', text: 'x', minWidth: '10px', maxWidth: '20px', minHeight: '1rem', maxHeight: '2rem' });
    for (const d of ['min-width:10px', 'max-width:20px', 'min-height:1rem', 'max-height:2rem']) {
      expect(atomFor(r, d)).toBeDefined();
    }
  });

  it('maps visual fields to longhands', () => {
    const r = styleOf('Stack', {
      id: 'a',
      children: [],
      bgColor: '#fff',
      borderColor: 'var(--color-primary-light-muted)',
      borderRadius: '8px',
    });
    expect(atomFor(r, 'background-color:#fff')).toBeDefined();
    for (const s of ['top', 'right', 'bottom', 'left']) {
      expect(atomFor(r, `border-${s}-color:var(--color-primary-light-muted)`)).toBeDefined();
    }
    for (const c of ['top-left', 'top-right', 'bottom-right', 'bottom-left']) {
      expect(atomFor(r, `border-${c}-radius:8px`)).toBeDefined();
    }
    expect(classes(r)).toContain(styles.bordered);
  });

  it('does not take visual fields from adaptive', () => {
    const r = styleOf('Stack', { id: 'a', children: [], adaptive: { mobile: { bgColor: '#fff', customCss: 'color:red' } } });
    expect(r.atoms).toHaveLength(0);
    expect(r.custom).toBeUndefined();
  });

  it('maps own fields: Stack gap and wrap, Text color and align, Image fit and ratio', () => {
    const s = styleOf('Stack', { id: 'a', children: [], gap: '12px', wrap: true });
    expect(atomFor(s, 'row-gap:12px')).toBeDefined();
    expect(atomFor(s, 'column-gap:12px')).toBeDefined();
    expect(atomFor(s, 'flex-wrap:wrap')).toBeDefined();
    const t = styleOf('Text', { id: 'a', text: 'x', color: 'var(--color-text)', align: 'center' });
    expect(atomFor(t, 'color:var(--color-text)')).toBeDefined();
    expect(atomFor(t, 'text-align:center')).toBeDefined();
    const i = styleOf('Image', { id: 'a', src: '/a.png', alt: '', fit: 'contain', aspectRatio: '16/9' });
    expect(atomFor(i, 'object-fit:contain')).toBeDefined();
    expect(atomFor(i, 'aspect-ratio:16/9')).toBeDefined();
  });
});

describe('styleOf static classes', () => {
  it('a Stack carries direction and alignment classes for every breakpoint', () => {
    const r = styleOf('Stack', { id: 'a', children: [], direction: 'row' });
    expect(classes(r)).toEqual(expect.arrayContaining(cls('row', 't-row', 'm-row')));
    expect(classes(r)).toEqual(expect.arrayContaining(cls('alignStart', 'crossStart')));
  });

  it('defaults to a column', () => {
    expect(classes(styleOf('Stack', { id: 'a', children: [] }))).toEqual(expect.arrayContaining(cls('col', 't-col', 'm-col')));
  });

  it('(c) adaptive direction gives prefixed static classes and no atom', () => {
    const r = styleOf('Stack', {
      id: 'a',
      children: [],
      direction: 'row',
      adaptive: { tablet: { direction: 'column' }, mobile: { direction: 'row' } },
    });
    expect(classes(r)).toEqual(expect.arrayContaining(cls('row', 't-col', 'm-row')));
    expect(classes(r)).not.toContain(styles['t-row']);
    expect(r.atoms).toHaveLength(0);
  });

  it('mobile inherits the tablet direction', () => {
    const r = styleOf('Stack', { id: 'a', children: [], direction: 'row', adaptive: { tablet: { direction: 'column' } } });
    expect(classes(r)).toEqual(expect.arrayContaining(cls('row', 't-col', 'm-col')));
  });

  it('every node carries width and height mode classes for all breakpoints (default hug)', () => {
    const r = styleOf('Button', { id: 'a', label: 'x' });
    expect(classes(r)).toEqual(expect.arrayContaining(cls('wHug', 't-wHug', 'm-wHug', 'hHug', 't-hHug', 'm-hHug')));
  });

  it('adaptive size modes override per breakpoint and cascade down', () => {
    const r = styleOf('Text', {
      id: 'a',
      text: 'x',
      widthMode: 'fill',
      heightMode: 'fixed',
      height: '10px',
      adaptive: { tablet: { widthMode: 'hug' }, mobile: { heightMode: 'fill' } },
    });
    expect(classes(r)).toEqual(
      expect.arrayContaining(cls('wFill', 't-wHug', 'm-wHug', 'hFixed', 't-hFixed', 'm-hFill')),
    );
  });

  it('(h) alignment maps to justify/align by direction like Meta4 align-style.ts', () => {
    const main = { start: 'alignStart', center: 'alignCenter', end: 'alignEnd', 'space-between': 'alignBetween', stretch: 'alignStart' };
    const cross = { start: 'crossStart', center: 'crossCenter', end: 'crossEnd', stretch: 'crossStretch', 'space-between': 'crossStart' };
    for (const v of Object.keys(main) as (keyof typeof main)[]) {
      const col = styleOf('Stack', { id: 'a', children: [], direction: 'column', verticalAlign: v, horizontalAlign: v });
      expect(classes(col)).toEqual(expect.arrayContaining(cls(main[v], cross[v])));
      const row = styleOf('Stack', { id: 'a', children: [], direction: 'row', verticalAlign: v, horizontalAlign: v });
      expect(classes(row)).toEqual(expect.arrayContaining(cls(main[v], cross[v])));
    }
    const rowMixed = styleOf('Stack', { id: 'a', children: [], direction: 'row', horizontalAlign: 'center', verticalAlign: 'end' });
    expect(classes(rowMixed)).toEqual(expect.arrayContaining(cls('alignCenter', 'crossEnd')));
    const colMixed = styleOf('Stack', { id: 'a', children: [], direction: 'column', horizontalAlign: 'center', verticalAlign: 'end' });
    expect(classes(colMixed)).toEqual(expect.arrayContaining(cls('alignEnd', 'crossCenter')));
  });

  it('re-derives alignment classes when the direction changes at a breakpoint', () => {
    const r = styleOf('Stack', {
      id: 'a',
      children: [],
      direction: 'row',
      horizontalAlign: 'center',
      adaptive: { mobile: { direction: 'column' } },
    });
    expect(classes(r)).toEqual(expect.arrayContaining(cls('alignCenter', 'crossStart', 'm-alignStart', 'm-crossCenter')));
    expect(classes(r)).not.toContain(styles['t-alignStart']);
  });

  it('non-Stack nodes get no direction or alignment classes', () => {
    const r = styleOf('Text', { id: 'a', text: 'x', horizontalAlign: 'center' });
    expect(classes(r)).not.toContain(styles.row);
    expect(classes(r)).not.toContain(styles.alignCenter);
  });
});

describe('layers beat module CSS by specificity, not by stylesheet order', () => {
  const classCount = (selector: string) => selector.match(/\.[\w-]+/g)!.length;
  it('every atom layer has at least two classes, more than a module rule (one class)', () => {
    const r = styleOf('Text', {
      id: 'a', text: 'x', padding: '1px', adaptive: { tablet: { padding: '2px' }, mobile: { padding: '3px' } },
    });
    const counts = r.atoms.filter((a) => a.css.includes('padding-top')).map((a) => classCount(a.css.replace(/@container[^{]*\{/, '').split('{')[0]!));
    expect(counts).toEqual([2, 3, 4]);
  });

  it('keeps the static classes layered and .bordered above module border resets', async () => {
    const source = readFileSync(new URL('./layout.module.css', import.meta.url), 'utf8');
    const layer = source.slice(source.indexOf('@layer'), source.indexOf('\n}\n'));
    expect(layer).not.toContain('.bordered');
    expect(source).toContain('.bordered.bordered {');
  });
});

describe('layout.module.css', () => {
  it('only uses literal media queries and the spec selectors', async () => {
    const source = readFileSync(new URL('./layout.module.css', import.meta.url), 'utf8');
    expect(source).not.toMatch(/@custom-media|--mobile|--tablet/);
    for (const rule of [
      '.row > .wFill { flex: 1 1 0; min-width: 0 }',
      '.col > .wFill { align-self: stretch;',
      '.row > .wFixed { flex: 0 0 auto;',
      '.col > .hFill { flex: 1 1 0; min-height: 0 }',
      '.t-row > .t-wFill',
      '.m-col > .m-hFixed',
    ]) {
      expect(source).toContain(rule);
    }
    expect(source).toContain('@container msf (max-width: 1024px)');
    expect(source).toContain('@container msf (max-width: 640px)');
  });
});

describe('styleOf customCss on the header zone', () => {
  it('ignores position and clipping overflow on the ready header block too, keeps the rest', () => {
    const r = styleOf('SiteHeader', { id: 'site-header-block', customCss: 'position: static; overflow: hidden; color: red' });
    expect(r.custom!.css).toContain('color:red');
    expect(r.custom!.css).not.toMatch(/position|overflow/);
    expect(styleOf('SiteHeader', { id: 'site-header-block', customCss: '&:hover { position: fixed }' }).custom).toBeUndefined();
  });

  it('ignores position and clipping overflow, keeps the rest', () => {
    const r = styleOf('Stack', { id: 'site-header', children: [], customCss: 'position: relative; overflow: hidden; overflow-y: auto; color: red' });
    expect(r.custom!.css).toContain('color:red');
    expect(r.custom!.css).not.toMatch(/position|overflow/);
    expect(styleOf('Stack', { id: 'site-header', children: [], customCss: 'overflow: visible' }).custom!.css).toContain('overflow:visible');
  });

  it('leaves other containers alone', () => {
    expect(styleOf('Stack', { id: 'hero', children: [], customCss: 'position: relative; overflow: hidden' }).custom!.css).toMatch(/position:relative/);
  });
});

describe('styleOf customCss', () => {
  it('(g) emits one rule with the b-<id> class repeated five times and its media blocks', () => {
    const r = styleOf('Stack', {
      id: 'hero',
      children: [],
      customCss: 'color: red; &:hover { opacity: .9 } @tablet { padding: 4px } @mobile { color: blue }',
    });
    expect(r.custom).toBeDefined();
    const c = r.custom!;
    const b = '.b-hero.b-hero.b-hero.b-hero.b-hero';
    expect(c.css).toContain(`${b}{color:red}`);
    expect(c.css).toContain(`${b}:hover{opacity:.9}`);
    expect(c.css).toContain(`${T}${b}{padding:4px}}`);
    expect(c.css).toContain(`${M}${b}{color:blue}}`);
    expect(classes(r)).toContain('b-hero');
    expect(c.href).toMatch(/^b-hero/);
  });

  it('has no custom rule and no b- class without customCss', () => {
    const r = styleOf('Text', { id: 'hero', text: 'x' });
    expect(r.custom).toBeUndefined();
    expect(classes(r)).not.toContain('b-hero');
  });

  it('renders the valid part after a partial parse and drops the rest silently', () => {
    const r = styleOf('Text', { id: 'a', text: 'x', customCss: 'color:red;&:hover{width:url(x)};height:1px' });
    expect(r.custom!.css).toContain('color:red');
    expect(r.custom!.css).toContain('height:1px');
    expect(r.custom!.css).not.toMatch(/url|hover/);
  });

  it('survives hostile customCss and ids without throwing', () => {
    for (const customCss of ['}</style><script>', 'a{', 5, null, {}, ['x'], 'x'.repeat(5000)]) {
      const r = styleOf('Text', { id: 'a', text: 'x', customCss });
      expect(JSON.stringify(r)).not.toMatch(/<|script|url\(/);
    }
    const r = styleOf('Text', { id: 'a b"><x', text: 'x', customCss: 'color:red' });
    expect(r.custom).toBeUndefined();
    expect(r.className).not.toMatch(/[<>"]/);
  });
});

describe('styleOf customCss on a Modal', () => {
  it('keeps every rule scoped to the node class, so it cannot reach the popup host', () => {
    const r = styleOf('Modal', { id: 'm', children: [], customCss: 'position: fixed; color: red; #msf-portal { display: none } @mobile { position: fixed }' });
    const css = r.custom?.css ?? '';
    expect(css).toContain('color:red');
    expect(css).not.toContain('#msf-portal');
    expect(css).not.toContain('display:none');
    for (const rule of css.match(/[^{}]+\{/g) ?? []) if (!rule.startsWith('@')) expect(rule).toContain('.b-m');
  });
});

describe('styleOf editor option', () => {
  it('drops top-level display, position and transform but keeps nested ones', () => {
    const customCss =
      'display:flex; position:relative; transform: scale(2); color: red; &:hover { display:block; transform: scale(1.1) } @tablet { display: grid; padding: 1px }';
    const r = styleOf('Stack', { id: 'a', children: [], customCss }, { editor: true });
    const c = r.custom!.css;
    expect(c).toContain('color:red');
    expect(c).toContain('padding:1px');
    expect(c).not.toMatch(/\{display:flex|;display:grid|\{display:grid|position:relative|transform:scale\(2\)/);
    expect(c).toContain(':hover{display:block;transform:scale(1.1)}');
    const site = styleOf('Stack', { id: 'a', children: [], customCss });
    expect(site.custom!.css).toContain('display:flex');
    expect(site.custom!.css).toContain('position:relative');
  });

  it('omits the custom rule when nothing is left', () => {
    expect(styleOf('Text', { id: 'a', text: 'x', customCss: 'display:none' }, { editor: true }).custom).toBeUndefined();
  });

  it('renders hidden as a translucent dashed outline instead of display:none', () => {
    const editor = styleOf('Text', { id: 'a', text: 'x', hidden: true }, { editor: true });
    const out = css(editor);
    expect(out).not.toContain('display');
    expect(out).toContain('{opacity:.4}');
    expect(out).toContain('{outline-style:dashed}');
    expect(out).toContain('{outline-width:1px}');
    expect(out).toMatch(/\{outline-color:var\(--puck-color-grey-07,#999\)\}/);
    expect(css(styleOf('Text', { id: 'a', text: 'x', hidden: true }))).toContain('display:none');
  });

  it('restores the outline and opacity when a breakpoint is visible again', () => {
    const r = styleOf('Text', { id: 'a', text: 'x', hidden: true, adaptive: { tablet: { hidden: false } } }, { editor: true });
    expect(css(r)).toContain('{opacity:1}');
    expect(css(r)).toContain('{outline-style:none}');
  });
});

describe('styleOf does not trust props', () => {
  const hostile = [
    '1px;color:red',
    '1px}body{color:red',
    'url(x)',
    'expression(1)',
    '</style><script>',
    '10px/*',
    '-5px',
    '1e3px',
    'calc(1px+2px)',
    'var(--x)',
    '\\31 px',
    '',
    ' 1px',
    'javascript:1',
  ];
  it.each(hostile)('(i) drops %j in every value field', (v) => {
    const r = styleOf('Stack', {
      id: 'a',
      children: [],
      width: v,
      height: v,
      widthMode: 'fixed',
      heightMode: 'fixed',
      minWidth: v,
      maxWidth: v,
      minHeight: v,
      maxHeight: v,
      padding: v,
      margin: v,
      gap: v,
      bgColor: v,
      borderColor: v,
      borderRadius: v,
      adaptive: { tablet: { padding: v, gap: v, width: v }, mobile: { margin: v, minHeight: v } },
    });
    expect(r.atoms).toEqual([]);
    expect(r.custom).toBeUndefined();
    expect(r.className).not.toMatch(/[^\w\s-]/);
    const t = styleOf('Text', { id: 'a', text: 'x', color: v, align: v });
    expect(t.atoms).toEqual([]);
    const i = styleOf('Image', { id: 'a', src: '/a', alt: '', aspectRatio: v, fit: v });
    expect(i.atoms).toEqual([]);
  });

  it('drops wrong types and unknown enum members, and survives non-object props', () => {
    for (const bad of [null, undefined, 5, 'x', [], () => 1]) {
      expect(() => styleOf('Text', bad as never)).not.toThrow();
    }
    const r = styleOf('Stack', {
      id: 'a',
      children: [],
      direction: 'diagonal',
      widthMode: 'wide',
      hidden: 'yes',
      wrap: 'true',
      horizontalAlign: 'left',
      adaptive: 'x',
    });
    expect(r.atoms).toEqual([]);
    expect(classes(r)).toEqual(expect.arrayContaining(cls('col', 'wHug', 'alignStart', 'crossStart')));
    expect(() => styleOf('Stack', { id: 'a', children: [], adaptive: { tablet: 5, mobile: null } })).not.toThrow();
  });

  it('(j) output stays inside the safe character set for generated props', () => {
    const SAFE = /^[.a-zA-Z0-9_\-:>*#(), %;{}@\s/]*$/;
    let seed = 0x5eed;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const sizes = ['0', 'auto', '12px', '1.5rem', '50%', '100vw', '8px 16px', '1px 2px 3px 4px', ...hostile];
    const colors = ['#fff', '#aabbcc', '#aabbccdd', 'rgb(1, 2, 3)', 'rgba(1,2,3,.5)', 'var(--color-primary-default)', ...hostile];
    const modes = ['fill', 'hug', 'fixed', 'x'];
    const aligns = ['start', 'center', 'end', 'space-between', 'stretch', 'x'];
    const layer = () => ({
      widthMode: pick(modes), heightMode: pick(modes), width: pick(sizes), height: pick(sizes),
      minWidth: pick(sizes), maxHeight: pick(sizes), padding: pick(sizes), margin: pick(sizes),
      horizontalAlign: pick(aligns), verticalAlign: pick(aligns), hidden: pick([true, false, 'x']),
      direction: pick(['row', 'column', 'x']), gap: pick(sizes), wrap: pick([true, false]),
    });
    for (let n = 0; n < 300; n++) {
      for (const editor of [false, true]) {
        const r = styleOf(
          'Stack',
          {
            id: 'n' + n, children: [], ...layer(), bgColor: pick(colors), borderColor: pick(colors), borderRadius: pick(sizes),
            customCss: pick(['color:red', '&:hover{opacity:.5}', '@tablet{padding:4px}', 'display:none', '}</style>']),
            adaptive: { tablet: layer(), mobile: layer() },
          },
          { editor },
        );
        for (const a of r.atoms) {
          expect(a.css).toMatch(SAFE);
          expect(a.href).toMatch(/^a-[0-9a-z]+$/);
        }
        if (r.custom) expect(r.custom.css).toMatch(SAFE);
        expect(r.className).toMatch(/^[\w\- ]*$/);
      }
    }
  });
});

describe('effectiveProps', () => {
  it('cascades adaptive overrides desktop to tablet to mobile', () => {
    const e = effectiveProps('Text', {
      id: 'a',
      text: 'x',
      variant: 'h1',
      adaptive: { tablet: { variant: 'h2' }, mobile: { align: 'center' } },
    });
    expect(e.desktop.variant).toBe('h1');
    expect(e.tablet.variant).toBe('h2');
    expect(e.mobile).toMatchObject({ variant: 'h2', align: 'center' });
  });
});

describe('breakpoints', () => {
  const root = new URL('..', import.meta.url).pathname;
  const walk = (dir: string, keep: (name: string) => boolean): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), keep) : keep(e.name) ? [join(dir, e.name)] : []));

  it('leave no @media for widths in the blocks package, module CSS included (motion preference is not a width)', () => {
    const files = walk(root, (n) => /\.(css|ts|tsx)$/.test(n) && !n.includes('.test.'));
    expect(files.filter((f) => /@media\b(?!\s*\(prefers-reduced-motion)/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('query the msf container at the BREAKPOINTS widths in every module CSS file', () => {
    const widths = [`max-width: ${BREAKPOINTS.tablet}px`, `max-width: ${BREAKPOINTS.mobile}px`];
    for (const file of walk(root, (n) => n.endsWith('.module.css'))) {
      const queries = [...readFileSync(file, 'utf8').matchAll(/@container\s+([^({]*)\(([^)]*)\)/g)];
      for (const [, name, cond] of queries) {
        expect(name!.trim(), file).toBe(BREAKPOINTS.container);
        expect(widths, file).toContain(cond);
      }
    }
  });
});

describe('styleOf in the canvas', () => {
  it('weighs a fill one class more than on the site, so the editor hover tint cannot hide it', () => {
    const props = { id: 'a', children: [], bgColor: '#3a0d17' };
    const depth = (editor: boolean) => /^((?:\.a-[0-9a-z]+)+)\{/.exec(css(styleOf('Stack', props, { editor })))![1]!.split('.').length - 1;
    expect(depth(true)).toBe(depth(false) + 1);
  });
});
