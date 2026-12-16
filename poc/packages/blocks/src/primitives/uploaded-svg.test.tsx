import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Image } from './image';
import { SiteFooter } from '../layout/site-footer';
import { SiteHeader } from '../layout/site-header';

const SVG = '/media/t1/websites/w1/logo.svg';
const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '');

// TODO(svg): remove the interim note when uploaded SVG is sanitised on the server; see docs/todo.md "Sanitise uploaded SVG".
describe('an uploaded SVG is only ever a picture', () => {
  it.each([
    ['Image', () => renderToStaticMarkup(<Image id="i" src={SVG} alt="Logo" />)],
    ['SiteHeader', () => renderToStaticMarkup(<SiteHeader id="h" items={[]} languages={[]} locale="en" siteName="Shop" logoSrc={SVG} logoAlt="Logo" />)],
    ['SiteFooter', () => renderToStaticMarkup(<SiteFooter id="f" columns={[]} languages={[]} locale="en" siteName="Shop" logoSrc={SVG} logoAlt="Logo" />)],
  ])('%s draws it through <img src> and never as markup, <object>, <embed> or a frame', (_n, render) => {
    const html = noStyle(render());
    expect(html).toContain(`<img `);
    expect(html).toContain(`src="${SVG}"`);
    expect(html).not.toMatch(/<(?:object|embed|iframe|svg|script)\b/i);
  });

  it('no block source writes raw markup or embeds a file with <object> or <embed>', () => {
    const root = join(__dirname, '..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx$/.test(name) && !/\.test\./.test(name)) files.push(path);
      }
    };
    walk(root);
    const offenders = files.filter((f) => /dangerouslySetInnerHTML|<object[\s>]|<embed[\s>]/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
