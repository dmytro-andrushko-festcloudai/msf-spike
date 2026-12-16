import { expect, test } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'popups-spike.localhost:3100';
const SITE = `http://${HOST}`;
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Popups spike', subdomain: 'popups-spike', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  const url = `${ORIGIN}/api/stores/${job.storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const content = [...draft.data.content, { type: 'Stack', props: { id: 'tall', minHeight: '4000px', children: [] } }];
  const saved = await request.put(url, { headers: await auth(), data: { data: { content, root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${job.storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
});

const FIXED = 'position:fixed;top:50%;left:50%;width:100px;height:100px;transform:translate(-50%,-50%)';

test('one portal host sits in the body, outside the page wrapper, and mirrors the theme', async ({ page }) => {
  await page.goto(SITE);
  const host = page.locator('#msf-portal');
  await expect(host).toHaveCount(1);
  const info = await page.evaluate(() => {
    const el = document.getElementById('msf-portal')!;
    const root = document.querySelector('main.theme-root') as HTMLElement;
    return {
      parent: el.parentElement === document.body,
      inPage: root.contains(el),
      position: getComputedStyle(el).position,
      pointer: getComputedStyle(el).pointerEvents,
      container: getComputedStyle(el).containerName,
      mirrored: (() => {
        const names = Array.from({ length: root.style.length }, (_, i) => root.style.item(i)).filter((n) => n.startsWith('--'));
        return names.length > 5 && names.every((n) => el.style.getPropertyValue(n) === root.style.getPropertyValue(n));
      })(),
      onlyVariables: Array.from({ length: el.style.length }, (_, i) => el.style.item(i)).every((n) => n.startsWith('--')),
      background: el.style.background,
      rect: el.getBoundingClientRect().toJSON(),
      view: [innerWidth, innerHeight],
    };
  });
  expect(info.parent).toBe(true);
  expect(info.inPage).toBe(false);
  expect(info.position).toBe('fixed');
  expect(info.pointer).toBe('none');
  expect(info.container).toBe('msf');
  expect(info.mirrored).toBe(true);
  expect(info.onlyVariables).toBe(true);
  expect(info.background).toBe('');
  expect([info.rect.width, info.rect.height]).toEqual(info.view);
});

test('a fixed layer in the host is centered by the window on a long page', async ({ page }) => {
  await page.goto(SITE);
  await page.evaluate(() => window.scrollTo(0, 2500));
  const centers = await page.evaluate((css) => {
    const place = (parent: Element) => {
      const el = document.createElement('div');
      el.style.cssText = css;
      parent.append(el);
      const r = el.getBoundingClientRect();
      el.remove();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    return { host: place(document.getElementById('msf-portal')!), wrapper: place(document.querySelector('main.theme-root')!), view: { x: innerWidth / 2, y: innerHeight / 2 } };
  }, FIXED);
  expect(centers.host.x).toBeCloseTo(centers.view.x, 0);
  expect(centers.host.y).toBeCloseTo(centers.view.y, 0);
  // The plan expected the container type of the wrapper to become the reference of `position: fixed`. It does not in this browser (spike result, see ADR 0013); a browser that does would show up here.
  test.info().annotations.push({ type: 'wrapper offset from the window center', description: String(Math.round(centers.wrapper.y - centers.view.y)) });
});

test('the empty host does not take clicks from the page, a layer in it does', async ({ page }) => {
  await page.goto(SITE);
  const hit = await page.evaluate((css) => {
    const host = document.getElementById('msf-portal')!;
    const layer = document.createElement('div');
    layer.style.cssText = css;
    host.append(layer);
    const r = layer.getBoundingClientRect();
    const onLayer = document.elementFromPoint(r.left + 5, r.top + 5) === layer;
    layer.remove();
    const onPage = document.elementFromPoint(5, 5) !== host;
    return { onLayer, onPage };
  }, FIXED);
  expect(hit).toEqual({ onLayer: true, onPage: true });
});

test('the global rule for hidden elements wins over a block display, and a stronger no-script rule still shows an element', async ({ page }) => {
  await page.goto(SITE);
  const shown = await page.evaluate(() => {
    const make = (extra: string) => {
      const el = document.createElement('div');
      el.hidden = true;
      el.setAttribute('data-x', '');
      el.style.cssText = extra;
      document.body.append(el);
      return el;
    };
    const plain = make('');
    const blockStyle = document.createElement('style');
    blockStyle.textContent = '[data-x]{display:block}';
    document.head.append(blockStyle);
    const hiddenWithBlock = getComputedStyle(plain).display;
    const rule = document.createElement('style');
    rule.textContent = '[data-x][data-x]{display:block!important}';
    document.head.append(rule);
    const withNoscriptRule = getComputedStyle(plain).display;
    plain.remove();
    blockStyle.remove();
    rule.remove();
    return { hiddenWithBlock, withNoscriptRule };
  });
  expect(shown.hiddenWithBlock).toBe('none');
  expect(shown.withNoscriptRule).toBe('block');
});

test('without script the page has no host and no dead markup of it', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(SITE);
  await expect(plain.locator('#msf-portal')).toHaveCount(0);
  await context.close();
});
