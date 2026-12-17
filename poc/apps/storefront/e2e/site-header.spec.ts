import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'scroll-header.localhost:3100';
const SITE = `http://${HOST}`;
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });

let storeId = '';

async function setScroll(request: APIRequestContext, headerScroll: string | undefined, ready = false, block: Record<string, unknown> = {}) {
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const content = draft.data.content
    .filter((node: { props: { id: string } }) => node.props.id !== 'tall' && node.props.id !== 'anchor-target')
    .map((node: { props: { id: string } }) => {
      if (node.props.id !== 'site-header') return node;
      const { headerScroll: _old, ...props } = node.props as Record<string, unknown>;
      return { ...node, props: { ...props, ...(headerScroll ? { headerScroll } : {}), ...(ready ? { children: [{ type: 'SiteHeader', props: { id: 'ready-header', items: [{ label: 'Shop', href: '/catalog' }, { label: 'About', href: '/about' }], ...block } }] } : {}) } };
    });
  content.push({ type: 'Stack', props: { id: 'tall', minHeight: '3000px', children: [] } }, { type: 'Stack', props: { id: 'anchor-target', minHeight: '600px', children: [] } });
  const saved = await request.put(url, { headers: await auth(), data: { data: { content, root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
}

const header = (page: import('@playwright/test').Page) => page.locator('#site-header');
const scrollTo = (page: import('@playwright/test').Page, y: number) => page.evaluate(async (to) => {
  window.scrollTo(0, to);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}, y);

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Scroll header', subdomain: 'scroll-header', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
});

test('a header without a value scrolls away with the page and carries no scroll markup', async ({ page, request }) => {
  await setScroll(request, undefined);
  await page.goto(SITE);
  await expect(header(page)).not.toHaveAttribute('data-header-scroll', /.*/);
  expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe('static');
});

test('a header that stays at the top sticks and never hides', async ({ page, request }) => {
  await setScroll(request, 'sticky');
  await page.goto(SITE);
  expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
  await scrollTo(page, 1500);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  expect(await header(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
});

test('a header that hides goes away on the way down, comes back on the way up and stays while it is in use', async ({ page, request }) => {
  await setScroll(request, 'autoHide');
  await page.goto(SITE);
  await expect(header(page)).toHaveAttribute('data-header-scroll', 'autoHide');
  await scrollTo(page, 40);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  await scrollTo(page, 1500);
  await expect(header(page)).toHaveAttribute('data-header-hidden', 'true');
  await scrollTo(page, 1300);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);

  await header(page).getByRole('link').first().focus();
  await scrollTo(page, 2500);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
});

test('without script the header that hides is in view', async ({ browser, request }) => {
  await setScroll(request, 'autoHide');
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(SITE);
  await expect(header(plain)).toBeVisible();
  expect(await header(plain).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
  await context.close();
});

test('a link to a place on the page does not land under a header that stays at the top', async ({ page, request }) => {
  for (const mode of ['sticky', 'autoHide']) {
    await setScroll(request, mode);
    await page.goto(`${SITE}#anchor-target`);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(2000);
    const [target, bottom] = await page.evaluate(() => [document.getElementById('anchor-target')!.getBoundingClientRect().top, document.getElementById('site-header')!.getBoundingClientRect().bottom]);
    expect(target, mode).toBeGreaterThanOrEqual(bottom - 1);
  }
});

test('an open menu keeps the header in view, and it hides again once the menu is closed', async ({ page, request }) => {
  await setScroll(request, 'autoHide', true);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  await scrollTo(page, 1500);
  await scrollTo(page, 1000);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  await header(page).locator('button[aria-expanded]').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await scrollTo(page, 1600);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await scrollTo(page, 2000);
  await expect(header(page)).toHaveAttribute('data-header-hidden', 'true');
});

test('the menu button opens with the keyboard, moves the focus into the panel, and gives it back on Escape', async ({ page, request }) => {
  await setScroll(request, 'sticky', true);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  const burger = header(page).locator('button[aria-expanded]').first();
  await expect(burger).toHaveAttribute('aria-expanded', 'false');
  await burger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Shop' })).toBeVisible();
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(burger).toBeFocused();
});

test('the cart link is there from the start and its count appears once the page is live and follows the cart', async ({ page, request }) => {
  await setScroll(request, 'sticky', true, { showCart: true });
  const html = await (await request.get(SITE)).text();
  expect(html).not.toContain('data-cart-count');
  await page.goto(SITE);
  await expect(header(page).locator('a[href="/cart"]')).toBeVisible();
  await expect(header(page).locator('[data-cart-count]')).toHaveCount(0);
  await page.evaluate(() => {
    localStorage.setItem('msf.cart', JSON.stringify([{ productId: 'p1', name: 'Beans', price: 10, quantity: 2 }, { productId: 'p2', name: 'Tea', price: 5, quantity: 1 }]));
    window.dispatchEvent(new Event('msf:cart'));
  });
  await expect(header(page).locator('[data-cart-count]')).toHaveText('3');
  await page.evaluate(() => {
    localStorage.removeItem('msf.cart');
    window.dispatchEvent(new Event('msf:cart'));
  });
  await expect(header(page).locator('[data-cart-count]')).toHaveCount(0);
});

test('without script a phone still has the menu links, and no button that does nothing', async ({ browser, request }) => {
  await setScroll(request, 'sticky', true);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } });
  const plain = await context.newPage();
  await plain.goto(SITE);
  await expect(header(plain).getByRole('link', { name: 'Shop' })).toBeVisible();
  await expect(header(plain).getByRole('link', { name: 'About' })).toBeVisible();
  await expect(header(plain).locator('button[aria-expanded]')).toBeHidden();
  await context.close();
});

// Base UI sends focus back from its focus guard one animation frame after Tab, so each key press is followed by two frames.
const settle = (page: import('@playwright/test').Page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

test('the menu panel keeps Tab and Shift+Tab inside while it is open', async ({ page, request }) => {
  await setScroll(request, 'sticky', true);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  await expect(page.locator('#msf-portal')).toHaveCount(1);
  await header(page).locator('button[aria-expanded]').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const stops = await dialog.locator('a[href], button').count();
  expect(stops).toBeGreaterThan(2);
  const where = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return { inside: !!el?.closest('[role="dialog"]'), label: (el?.getAttribute('aria-label') ?? el?.textContent ?? el?.tagName ?? '').trim() };
  });
  for (const key of ['Tab', 'Shift+Tab']) {
    const seen = new Set<string>();
    for (let i = 0; i < stops + 4; i += 1) {
      await page.keyboard.press(key);
      await settle(page);
      const now = await where();
      expect(now.inside, `${key} press ${i + 1} landed on "${now.label}"`).toBe(true);
      seen.add(now.label);
    }
    expect(seen.size, `${key} visits every stop of the panel`).toBe(stops);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(header(page).locator('button[aria-expanded]').first()).toBeFocused();
});

for (const width of [390, 820]) {
  for (const mode of ['sticky', 'autoHide'] as const) {
    test(`the menu panel opens in the popup layer right under the header at ${width} px with a ${mode} header, far down the page too`, async ({ page, request }) => {
      await setScroll(request, mode, true);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(SITE);
      await expect(page.locator('#msf-portal')).toHaveCount(1);
      const burger = header(page).locator('button[aria-expanded]').first();
      for (const y of [0, 1500]) {
        await scrollTo(page, y);
        if (y > 0) await scrollTo(page, y - 200);
        await burger.click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        expect(await dialog.evaluate((el) => !!el.closest('#msf-portal'))).toBe(true);
        const [bottom, box] = [await header(page).evaluate((el) => el.getBoundingClientRect().bottom), (await dialog.boundingBox())!];
        expect(Math.abs(box.y - bottom), `panel top ${box.y}, header bottom ${bottom} at scroll ${y}`).toBeLessThanOrEqual(1);
        expect(box.y + box.height).toBeLessThanOrEqual(800);
        expect(box.width).toBe(width);
        await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
        if (y === 0) await page.screenshot({ path: `${process.env.MSF_SHOTS ?? 'test-results'}/drawer-${mode}-${width}.png` });
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(burger).toBeFocused();
      }
    });
  }
}

test.describe('the header over the first section', () => {
  const block = (page: import('@playwright/test').Page) => page.locator('[data-site-header]').first();
  const look = (page: import('@playwright/test').Page) =>
    block(page).evaluate((el) => {
      const zone = document.getElementById('site-header')!;
      const first = zone.nextElementSibling!;
      return {
        solid: el.getAttribute('data-solid'),
        overlay: el.getAttribute('data-overlay'),
        position: getComputedStyle(el).position,
        background: getComputedStyle(el).backgroundColor,
        color: getComputedStyle(el).color,
        zoneHeight: zone.getBoundingClientRect().height,
        blockTop: el.getBoundingClientRect().top,
        blockBottom: el.getBoundingClientRect().bottom,
        firstTop: first.getBoundingClientRect().top + window.scrollY,
        scroll: window.scrollY,
        shadow: getComputedStyle(el).boxShadow,
      };
    });
  const TRANSPARENT = 'rgba(0, 0, 0, 0)';

  test('is transparent over the first section at the top, solid after a small scroll, and transparent again at the top', async ({ page, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'home', textColor: 'light' });
    await page.goto(SITE);
    await expect(block(page)).toHaveAttribute('data-overlay', 'light');
    let now = await look(page);
    expect(now).toMatchObject({ solid: null, position: 'absolute', background: TRANSPARENT, color: 'rgb(255, 255, 255)', zoneHeight: 0 });
    expect(now.firstTop).toBeCloseTo(now.blockTop, 0);
    expect(now.firstTop).toBeLessThan(now.blockBottom - 10);

    await scrollTo(page, 10);
    expect((await look(page)).solid).toBeNull();
    await scrollTo(page, 100);
    await expect(block(page)).toHaveAttribute('data-solid', 'true');
    now = await look(page);
    expect(now.background).not.toBe(TRANSPARENT);
    expect(now.color).not.toBe('rgb(255, 255, 255)');
    expect(now.blockTop).toBe(0);
    await scrollTo(page, 0);
    await expect(block(page)).not.toHaveAttribute('data-solid', /.*/);
  });

  test('the dark text colour is used while it is transparent', async ({ page, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'all', textColor: 'dark' });
    await page.goto(SITE);
    expect((await look(page)).color).toBe('rgb(17, 17, 17)');
  });

  test('"home" covers the home page only, "all" covers every page', async ({ page, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'home' });
    await page.goto(`${SITE}/about`);
    expect((await look(page)).overlay).toBeNull();
    await page.goto(SITE);
    expect((await look(page)).overlay).toBe('light');
    await setScroll(request, 'sticky', true, { overlay: 'all' });
    await page.goto(`${SITE}/about`);
    expect((await look(page)).overlay).toBe('light');
  });

  test('the server HTML already has the right state, so nothing flashes', async ({ request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'home' });
    expect(await (await request.get(SITE)).text()).toContain('data-overlay="light"');
    expect(await (await request.get(`${SITE}/about`)).text()).not.toContain('data-overlay');
  });

  test('keeps the header over the section and sticky while it scrolls, with the menu panel solid and readable', async ({ page, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'all', layout: 'minimal' });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(SITE);
    expect((await look(page)).solid).toBeNull();
    await block(page).locator('button[aria-expanded]').first().click();
    const panel = page.getByRole('dialog');
    await expect(panel).toBeVisible();
    await expect(block(page)).toHaveAttribute('data-solid', 'true');
    const colours = await panel.evaluate((el) => ({ background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }));
    expect(colours.background).not.toBe(TRANSPARENT);
    expect(colours.color).not.toBe(colours.background);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(block(page)).not.toHaveAttribute('data-solid', /.*/);
  });

  test('slides away with auto-hide and comes back, staying solid in between', async ({ page, request }) => {
    await setScroll(request, 'autoHide', true, { overlay: 'all' });
    await page.goto(SITE);
    await page.waitForLoadState('networkidle');
    await scrollTo(page, 600);
    await scrollTo(page, 1500);
    await expect(header(page)).toHaveAttribute('data-header-hidden', 'true');
    await expect.poll(() => block(page).evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
    await scrollTo(page, 1300);
    await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
    expect((await look(page)).solid).toBe('true');
    await expect.poll(async () => (await look(page)).blockTop).toBe(0);
  });

  test('with "static" it scrolls away with the page', async ({ page, request }) => {
    await setScroll(request, undefined, true, { overlay: 'all' });
    await page.goto(SITE);
    expect(await look(page)).toMatchObject({ position: 'absolute', zoneHeight: 0, blockTop: 0 });
    await scrollTo(page, 1500);
    expect((await look(page)).blockBottom).toBeLessThan(0);
  });

  test('without script the header keeps its normal look and does not cover the first section', async ({ browser, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'all' });
    const context = await browser.newContext({ javaScriptEnabled: false });
    const plain = await context.newPage();
    await plain.goto(SITE);
    const now = await look(plain);
    expect(now.background).not.toBe(TRANSPARENT);
    expect(now.position).toBe('relative');
    expect(now.zoneHeight).toBeGreaterThan(30);
    expect(now.firstTop).toBeGreaterThanOrEqual(now.blockBottom - 1);
    await context.close();
  });

  for (const mode of [undefined, 'sticky', 'autoHide']) {
    test(`becomes solid after a small scroll and has a shadow only once scrolled (${mode ?? 'static'})`, async ({ page, request }) => {
      await setScroll(request, mode, true, { overlay: 'all' });
      await page.goto(SITE);
      expect((await look(page)).shadow).toBe('none');
      await scrollTo(page, 100);
      await expect(block(page)).toHaveAttribute('data-solid', 'true');
      await expect(block(page)).toHaveAttribute('data-scrolled', 'true');
      expect((await look(page)).shadow).toContain('rgba(0, 0, 0, 0.15) 0px 2px 8px');
      if (mode === undefined) return;
      await scrollTo(page, 0);
      await expect(block(page)).not.toHaveAttribute('data-solid', /.*/);
      expect((await look(page)).shadow).toBe('none');
    });
  }

  test('stays transparent after scrolling when asked to, with the shadow, and is solid with the menu open', async ({ page, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'all', afterScroll: 'transparent', layout: 'minimal' });
    await page.goto(SITE);
    await scrollTo(page, 300);
    await expect(block(page)).toHaveAttribute('data-scrolled', 'true');
    const now = await look(page);
    expect(now).toMatchObject({ solid: null, background: TRANSPARENT, color: 'rgb(255, 255, 255)', blockTop: 0 });
    expect(now.shadow).toContain('0px 2px 8px');
    await page.setViewportSize({ width: 390, height: 800 });
    await block(page).locator('button[aria-expanded]').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(block(page)).toHaveAttribute('data-solid', 'true');
    await expect.poll(async () => (await look(page)).background).not.toBe(TRANSPARENT);
    await page.keyboard.press('Escape');
    await expect(block(page)).not.toHaveAttribute('data-solid', /.*/);
  });

  test('fades out after scrolling: a gradient of one colour behind the menu, no solid fill and no shadow, nothing at the top', async ({ page, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'all', afterScroll: 'fade', fadeColor: '#2e0102' });
    await page.goto(SITE);
    const paint = () => block(page).evaluate((el) => ({ image: getComputedStyle(el).backgroundImage, colour: getComputedStyle(el).backgroundColor, shadow: getComputedStyle(el).boxShadow, text: getComputedStyle(el).color, height: el.getBoundingClientRect().height }));
    expect(await paint()).toMatchObject({ image: 'none', colour: TRANSPARENT, shadow: 'none' });
    await scrollTo(page, 300);
    await expect(block(page)).toHaveAttribute('data-scrolled', 'true');
    const now = await paint();
    expect(now.image).toMatch(/^linear-gradient\(rgb\(46, 1, 2\), .*\/ 0\)\)?$|^linear-gradient\(rgb\(46, 1, 2\), rgba\(\d+, \d+, \d+, 0\)\)$/);
    expect(now).toMatchObject({ colour: TRANSPARENT, shadow: 'none', text: 'rgb(255, 255, 255)' });
    await expect(block(page)).not.toHaveAttribute('data-solid', /.*/);
    await scrollTo(page, 0);
    expect((await paint()).image).toBe('none');
  });

  test('the fade takes the text colour of the theme when no colour is chosen, and the open menu panel stays solid', async ({ page, request }) => {
    await setScroll(request, 'sticky', true, { overlay: 'all', afterScroll: 'fade', layout: 'minimal' });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(SITE);
    await scrollTo(page, 300);
    expect(await block(page).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('linear-gradient(');
    await block(page).locator('button[aria-expanded]').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(block(page)).toHaveAttribute('data-solid', 'true');
    await expect.poll(() => block(page).evaluate((el) => getComputedStyle(el).backgroundImage)).toBe('none');
    await expect.poll(async () => (await look(page)).background).not.toBe(TRANSPARENT);
  });
});

const SPLIT = {
  layout: 'split',
  items: [
    { label: 'Shop', href: '/catalog' },
    { label: 'Delivery', href: '/delivery' },
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ],
  showCart: true,
  cta: { label: 'Order now', href: '/catalog' },
};

test('the split header puts the logo in the middle, two links on each side, the language first and the cart and button last', async ({ page, request }) => {
  await setScroll(request, 'sticky', true, SPLIT);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(SITE);
  const bar = header(page);
  const box = async (locator: import('@playwright/test').Locator) => (await locator.first().boundingBox())!;
  const logo = await box(bar.locator('a[href="/"][aria-label]'));
  const [shop, delivery, about, contact, order, cart] = await Promise.all(['Shop', 'Delivery', 'About', 'Contact', 'Order now'].map((name) => box(bar.getByRole('link', { name, exact: true }))).concat(box(bar.locator('a[href="/cart"]'))));
  expect(shop!.x).toBeLessThan(delivery!.x);
  expect(delivery!.x + delivery!.width).toBeLessThanOrEqual(logo.x);
  expect(about!.x).toBeGreaterThanOrEqual(logo.x + logo.width);
  expect(contact!.x).toBeGreaterThan(about!.x);
  expect(order!.x).toBeGreaterThan(contact!.x);
  expect(cart!.x).toBeGreaterThan(order!.x);
  const barBox = (await bar.boundingBox())!;
  expect(Math.abs(logo.x + logo.width / 2 - (barBox.x + barBox.width / 2))).toBeLessThan(2);
  expect(barBox.x + barBox.width - (cart!.x + cart!.width)).toBeLessThan(40);
  await expect(bar.locator('button[aria-expanded]')).toBeHidden();
  await expect(bar.locator('nav')).toHaveCount(1);
});

test('the split header becomes the bar with the menu button on a phone, and the panel keeps the links in order', async ({ page, request }) => {
  await setScroll(request, 'sticky', true, SPLIT);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  const bar = header(page);
  await expect(bar.getByRole('link', { name: 'Shop', exact: true })).toBeHidden();
  await expect(bar.getByRole('link', { name: 'About', exact: true })).toBeHidden();
  const logo = (await bar.locator('a[href="/"][aria-label]').first().boundingBox())!;
  const burger = (await bar.locator('button[aria-expanded]').boundingBox())!;
  expect(logo.x).toBeLessThan(burger.x);
  await bar.locator('button[aria-expanded]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('link')).toHaveText(['Shop', 'Delivery', 'About', 'Contact', 'Order now']);
});
