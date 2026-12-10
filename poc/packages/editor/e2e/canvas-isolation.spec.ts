import { expect, test, type Page } from '@playwright/test';
import { openEditor, openSite } from './support/fixture';

const PROPS = [
  'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'word-spacing',
  'text-align', 'text-transform', 'text-decoration-line', 'color', 'background-color', 'box-sizing', 'display',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'list-style-type', 'opacity',
];

interface Snapshot {
  key: string;
  style: Record<string, string>;
}

// Runs inside the page. Puck's own wrappers (a block's drag wrapper and the root dropzone, which have no class of ours) and the `b-` class (a hash of the node's random id) are skipped; the rest of the canvas is paired with the site's elements by order.
function collect(args: { root: string; props: string[] }): Snapshot[] {
  const root = document.querySelector(args.root)!;
  const out: Snapshot[] = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.tagName === 'STYLE') continue;
    const classes = [...el.classList].filter((c) => !/^_[A-Z]/.test(c) && !c.startsWith('b-'));
    if (classes.length === 0 && (el.hasAttribute('data-puck-component') || el.hasAttribute('data-puck-dropzone'))) continue;
    const cs = getComputedStyle(el);
    out.push({ key: `${el.tagName.toLowerCase()}.${classes.join('.')}`, style: Object.fromEntries(args.props.map((p) => [p, cs.getPropertyValue(p)])) });
  }
  return out;
}

function diff(site: Snapshot[], canvas: Snapshot[]): string[] {
  expect(canvas.map((s) => s.key)).toEqual(site.map((s) => s.key));
  const out: string[] = [];
  site.forEach((s, i) => {
    for (const p of PROPS) if (s.style[p] !== canvas[i]!.style[p]) out.push(`${s.key} ${p}: site ${s.style[p]} | canvas ${canvas[i]!.style[p]}`);
  });
  return out;
}

async function compare(page: Page, opts: { beforeSnapshot?: (page: Page) => Promise<void>; query?: string } = {}) {
  const editor = await openEditor(page, 'all', opts.query);
  const site = await openSite(page, 'all', 1280);
  await site.waitForSelector('main *');
  const siteShot = await site.evaluate(collect, { root: 'main', props: PROPS });
  await opts.beforeSnapshot?.(editor.page);
  await editor.page.waitForTimeout(300);
  const canvasShot = await editor.page.evaluate(collect, { root: '.msf-canvas [data-puck-entry]', props: PROPS });
  return { compared: siteShot.length, differences: diff(siteShot, canvasShot) };
}

// The harness serves the shell through Vite, so each stylesheet is a <style data-vite-dev-id>.
const dropStylesheet = (id: string) => (page: Page) =>
  page.evaluate((needle) => {
    const styles = [...document.querySelectorAll('style[data-vite-dev-id]')].filter((s) => s.getAttribute('data-vite-dev-id')!.includes(needle));
    styles.forEach((s) => s.remove());
    if (styles.length === 0) throw new Error(`no stylesheet ${needle}`);
  }, id);

test.describe('canvas isolation from the host application', () => {
  test('every block element has the computed style it has on the public site, inside a CssBaseline and Meta4-style host', async ({ page }) => {
    const { compared, differences } = await compare(page);
    console.log(`isolated: ${compared} elements, ${differences.length} differences`);
    expect(compared).toBeGreaterThan(100);
    if (process.env.ISOLATION_DUMP) console.log(differences.map((d) => d.replace(/\._[^ ]*? /, ' ')).join('\n'));
    expect(differences).toEqual([]);
  });

  test('without the reset the host styles leak (the comparison can fail)', async ({ page }) => {
    const { compared, differences } = await compare(page, { beforeSnapshot: dropStylesheet('canvas-reset.css') });
    console.log(`without reset: ${compared} elements, ${differences.length} differences`);
    expect(differences.length).toBeGreaterThan(0);
  });

  test('the same reset inside a cascade layer loses to the host styles', async ({ page }) => {
    const layered = async (editorPage: Page) => {
      await editorPage.evaluate(() => {
        const style = [...document.querySelectorAll('style[data-vite-dev-id]')].find((s) => s.getAttribute('data-vite-dev-id')!.includes('canvas-reset.css'))!;
        style.textContent = `@layer msf-reset { ${style.textContent} }`;
      });
    };
    const { differences } = await compare(page, { beforeSnapshot: layered });
    console.log(`layered reset: ${differences.length} differences`);
    expect(differences.length).toBeGreaterThan(0);
  });

  // The harness adds host rules the reset cannot beat; the counts are measured limits, recorded in the findings document.
  for (const host of ['scoped', 'important']) {
    test(`a host rule with ${host === 'scoped' ? 'a class in its selector' : '!important'} still reaches the canvas (known limit)`, async ({ page }) => {
      const { differences } = await compare(page, { query: `?host=${host}` });
      console.log(`${host} host rule: ${differences.length} differences`);
      expect(differences.length).toBeGreaterThan(0);
    });
  }
});
