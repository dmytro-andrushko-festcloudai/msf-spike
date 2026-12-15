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
    // A form's messages and spam trap exist only on the site; the canvas draws the form as a plain box.
    if (el.tagName === 'STYLE' || el.hasAttribute('data-site-only')) continue;
    const classes = [...el.classList].filter((c) => !/^_[A-Z]/.test(c) && !c.startsWith('b-'));
    if (classes.length === 0 && (el.hasAttribute('data-puck-component') || el.hasAttribute('data-puck-dropzone'))) continue;
    const cs = getComputedStyle(el);
    out.push({ key: `${el.tagName === 'FORM' ? 'div' : el.tagName.toLowerCase()}.${classes.join('.')}`, style: Object.fromEntries(args.props.map((p) => [p, cs.getPropertyValue(p)])) });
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

async function compare(page: Page, opts: { beforeSnapshot?: (page: Page) => Promise<void>; query?: string; siteQuery?: string } = {}) {
  const editor = await openEditor(page, 'all', opts.query);
  const site = await openSite(page, 'all', 1280, 900, opts.siteQuery);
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
    expect(compared).toBeGreaterThan(65);
    if (process.env.ISOLATION_DUMP) console.log(differences.join('\n'));
    expect(differences).toEqual([]);
  });

  test('without the reset the host styles leak (the comparison can fail)', async ({ page }) => {
    const { differences } = await compare(page, { beforeSnapshot: dropStylesheet('canvas-reset.css') });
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
    expect(differences.length).toBeGreaterThan(0);
  });

  test('with a themed primary colour and no :root tokens, only canvas-tokens.css supplies the tokens and the canvas still matches the site', async ({ page }) => {
    const query = '&primary=%23d81b60';
    const { compared, differences } = await compare(page, { query: `?tokens=scoped${query}`, siteQuery: query });
    expect(compared).toBeGreaterThan(65);
    expect(differences).toEqual([]);
  });

  test('the harness really leaves the :root tokens out in that mode', async ({ page }) => {
    const { page: editorPage } = await openEditor(page, 'all', '?tokens=scoped');
    expect(await editorPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary-default'))).toBe('');
    expect(await editorPage.evaluate(() => getComputedStyle(document.querySelector('.msf-canvas')!).getPropertyValue('--color-primary-default'))).toBe('#0b5fff');
  });

  // The harness adds host rules the reset cannot beat; the counts are measured limits, recorded in the findings document.
  for (const host of ['scoped', 'important']) {
    test(`a host rule with ${host === 'scoped' ? 'a class in its selector' : '!important'} still reaches the canvas (known limit)`, async ({ page }) => {
      const { differences } = await compare(page, { query: `?host=${host}` });
      expect(differences.length).toBeGreaterThan(0);
    });
  }

  test('a host :hover or :disabled rule (specificity >= (0,1,0)) beats the reset (known limit)', async ({ page }) => {
    const editor = await openEditor(page, 'all', '?host=pseudo');
    const site = await openSite(page, 'all', 1280);
    const probe = async (p: Page, root: string) => {
      const submit = p.locator(`${root} button[type=submit]`).first();
      await submit.evaluate((b) => ((b as HTMLButtonElement).disabled = true));
      const link = p.locator(`${root} a[href="/x"]`).first();
      await link.hover();
      return {
        disabledBackground: await submit.evaluate((b) => getComputedStyle(b).backgroundColor),
        hoverColor: await link.evaluate((a) => getComputedStyle(a).color),
      };
    };
    const onSite = await probe(site, 'main');
    const onCanvas = await probe(editor.page, '.msf-canvas');
    expect(onCanvas.disabledBackground).not.toBe(onSite.disabledBackground);
    expect(onCanvas.hoverColor).not.toBe(onSite.hoverColor);
  });
});
