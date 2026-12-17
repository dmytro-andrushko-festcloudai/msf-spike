import { expect, test, type Page } from '@playwright/test';
import { choose, openEditor, optionsOf, openSite, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>, children?: TreeNode[]): TreeNode => ({ type, props: { ...props, ...(children ? { children } : {}) } as TreeNode['props'] });

const MENU = [
  { label: 'Shop', href: '/catalog' },
  { label: 'About us', href: '/about' },
];
const BUTTON = { label: 'Order now', href: '/catalog', newTab: true };

const body = node('Stack', { id: 'body-box', as: 'div' }, [node('Text', { id: 'body', text: 'Body' })]);
const footer = node('Stack', { id: 'site-footer', as: 'footer' }, [node('Text', { id: 'small', text: 'Small' })]);

const content = (page: Page) => page.evaluate(() => (window as unknown as { __api: { appState: { data: { content: TreeNode[] } } } }).__api.appState.data.content);
const headerChildren = async (page: Page) => (await content(page)).find((n) => n.props.id === 'site-header')!.props.children ?? [];

test.describe('the ready header in the editor', () => {
  test('is offered for the selected header zone and, once added, sits inside that zone only', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header' }, [node('Text', { id: 'promo', text: 'Promo' })]), body, footer]);
    await open.canvas.locator('[data-puck-component="site-header"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(page.getByTestId('drawer-item:SiteHeader')).toBeVisible();
    await expect(page.getByTestId('drawer-item:SiteFooter')).toBeHidden();

    // Dropping a tile on a selected zone does not register in the harness, so the insert is sent as Puck's own action.
    await page.evaluate(() => (window as unknown as { __api: { dispatch(a: unknown): void } }).__api.dispatch({ type: 'insert', componentType: 'SiteHeader', destinationIndex: 0, destinationZone: 'site-header:children' }));
    await expect.poll(async () => (await headerChildren(page)).map((n) => n.type)).toEqual(['SiteHeader', 'Text']);
    expect(JSON.stringify((await content(page)).filter((n) => n.props.id !== 'site-header'))).not.toContain('SiteHeader');

    const added = (await headerChildren(page))[0];
    await open.canvas.locator(`[data-puck-component="${added.props.id}"]`).click({ position: { x: 3, y: 3 }, force: true });
    await expect(page.getByTestId('block-problems')).toHaveCount(0);
    await expect(page.locator('[data-field="layout"]').getByRole('combobox')).toBeVisible();
  });

  test('keeps the menu, the button and the switches when the layout changes', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const header = node('SiteHeader', { id: 'hd', layout: 'classic', items: MENU, cta: BUTTON, showCart: true, showLanguageSwitcher: false });
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header' }, [header]), body, footer]);
    await open.canvas.locator('[data-puck-component="hd"]').click({ position: { x: 3, y: 3 }, force: true });

    const layout = page.locator('[data-field="layout"]');
    await expect(layout.getByRole('combobox')).toBeVisible();
    await choose(layout, 'Logo in the middle, menu underneath');
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).layout).toBe('centered');
    await choose(layout, 'Logo in the middle, menu on both sides');
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).layout).toBe('split');
    await expect(open.canvas.locator('[data-layout="split"]').first()).toBeVisible();
    await choose(layout, 'Logo and a menu button only');
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).layout).toBe('minimal');

    const props = (await headerChildren(page))[0].props as Record<string, unknown>;
    expect(props).toMatchObject({ items: MENU, cta: BUTTON, showCart: true, showLanguageSwitcher: false });
    await expect(open.canvas.locator('[data-layout="minimal"]').first()).toBeVisible();
    await expect(open.canvas.locator('[data-puck-component="hd"]')).toContainText('About us');
  });

  test('says in plain words, next to the block, that the zone already has a header, and changes nothing', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header' }, [node('SiteHeader', { id: 'hd', items: MENU }), node('SiteHeader', { id: 'hd2' })]), body, footer]);
    await open.canvas.locator('[data-puck-component="hd2"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(page.getByTestId('block-problems')).toContainText('The site header can have only one header block');
    expect((await headerChildren(page)).length).toBe(2);
  });
});

test.describe('the ready header on the canvas', () => {
  const dump = (e: Element) => {
    const cs = getComputedStyle(e);
    const top = (selector: string) => Math.round(e.querySelector(selector)!.getBoundingClientRect().top);
    return { display: cs.display, areas: cs.gridTemplateAreas, logo: top('a[aria-label]'), menu: top('[data-header-menu]'), actions: top('[data-header-actions]') };
  };
  const header = node('SiteHeader', { id: 'hd', layout: 'classic', items: MENU, showCart: true, showLanguageSwitcher: false });

  test('the header is one grid row on a wide canvas, as on the site', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header' }, [header]), body, footer]);
    expect(await open.canvasWidth()).toBeGreaterThan(1100);
    const canvas = await open.canvas.locator('[data-site-header]').first().evaluate(dump);
    expect(canvas.display).toBe('grid');
    expect(canvas.areas).toBe('"logo menu actions"');
    expect(canvas.menu).toBeLessThan(canvas.logo + 30);
    expect(canvas.actions).toBeLessThan(canvas.logo + 30);

    const site = await openSite(page, [node('Stack', { id: 'site-header', as: 'header' }, [header]), body, footer], 1700);
    const published = await site.locator('[data-site-header]').first().evaluate(dump);
    expect(canvas.display).toBe(published.display);
    expect(canvas.areas).toBe(published.areas);
  });

  test('a narrow canvas collapses to the logo and the burger, as the site does at that width', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const tree = [node('Stack', { id: 'site-header', as: 'header' }, [header]), body, footer];
    const open = await openEditor(page, tree);
    await page.getByTestId('device:mobile').click();
    await expect.poll(open.canvasWidth).toBeLessThan(500);
    const canvas = open.canvas.locator('[data-site-header]').first();
    const [display, areas, menuShown, burgerShown] = await canvas.evaluate((e) => [getComputedStyle(e).display, getComputedStyle(e).gridTemplateAreas, getComputedStyle(e.querySelector('[data-header-menu]')!).display, getComputedStyle(e.querySelector('[class*=burger]')!).display]);
    expect(display).toBe('grid');
    expect(areas).toBe('"logo actions"');
    expect(menuShown).toBe('none');
    expect(burgerShown).not.toBe('none');
  });
});

test.describe('the header over the first section in the editor', () => {
  const tree = (props: Record<string, unknown>) => [
    node('Stack', { id: 'site-header', as: 'header', direction: 'column' }, [node('SiteHeader', { id: 'hd', items: MENU, ...props })]),
    node('Stack', { id: 'hero', as: 'section', direction: 'column', height: '300px' }, [node('Text', { id: 'hero-text', text: 'Hero' })]),
    footer,
  ];
  const rect = (open: { canvas: import('@playwright/test').Locator }, selector: string) => open.canvas.locator(selector).first().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height };
  });

  test('an ordinary header keeps its own space above the first section', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, tree({}));
    const header = await rect(open, '[data-puck-component="hd"]');
    const hero = await rect(open, '[data-puck-component="hero"]');
    expect(header.height).toBeGreaterThan(30);
    expect(hero.top).toBeGreaterThanOrEqual(header.bottom - 1);
  });

  for (const overlay of ['home', 'all']) test(`with "${overlay}" the zone takes no space and the first section lies under the header`, async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, tree({ overlay, textColor: 'dark' }));
    await expect(open.canvas.locator('[data-puck-component="hd"][data-overlay="dark"]')).toHaveCount(1);
    const zone = await rect(open, '[data-puck-component="site-header"]');
    const header = await rect(open, '[data-puck-component="hd"]');
    const hero = await rect(open, '[data-puck-component="hero"]');
    expect(zone.height).toBe(0);
    expect(header.height).toBeGreaterThan(30);
    expect(header.top).toBeCloseTo(hero.top, 0);
    expect(hero.top).toBeLessThan(header.bottom - 10);
    expect(await open.canvas.locator('[data-puck-component="hd"]').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    expect(await open.canvas.locator('[data-puck-component="hd"] a').first().evaluate((e) => getComputedStyle(e).color)).toBe('rgb(17, 17, 17)');
  });

  test('is still there when the header is selected and hovered', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, tree({ overlay: 'all' }));
    const block = open.canvas.locator('[data-puck-component="hd"]');
    await block.click({ position: { x: 3, y: 3 }, force: true });
    await expect(page.locator('[data-field="overlay"]')).toBeVisible();
    expect(await rect(open, '[data-puck-component="hd"]').then((r) => r.top)).toBeCloseTo((await rect(open, '[data-puck-component="hero"]')).top, 0);
    expect((await rect(open, '[data-puck-component="site-header"]')).height).toBe(0);
    await block.hover({ force: true });
    expect(await block.evaluate((e) => getComputedStyle(e).position)).toBe('absolute');
  });

  test('the owner turns it on from the panel, and the text colour appears only then', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, tree({}));
    await open.canvas.locator('[data-puck-component="hd"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(page.locator('[data-field="textColor"]')).toHaveCount(0);
    await choose(page.locator('[data-field="overlay"]'), 'Home page only');
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).overlay).toBe('home');
    await expect(page.locator('[data-field="textColor"]').getByRole('combobox')).toBeVisible();
    await expect(page.getByText('Add some top space to that section')).toBeVisible();
    expect((await rect(open, '[data-puck-component="site-header"]')).height).toBe(0);
  });
});

test.describe('the scrolling choice of the header container', () => {
  test('is in the panel for the header container, offers the three choices in plain words and keeps the choice', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header', direction: 'column', padding: '20px' }, [node('SiteHeader', { id: 'hd', items: MENU })]), body, footer]);
    await open.canvas.locator('[data-puck-component="site-header"]').click({ position: { x: 3, y: 3 }, force: true });
    const field = page.locator('[data-field="headerScroll"]');
    await expect(field.getByRole('combobox')).toBeVisible();
    const labels = (await optionsOf(field)).filter((l) => l !== '' && l !== '—');
    expect(labels).toEqual(['Scrolls away', 'Stays at the top', 'Hides on scroll down']);
    await choose(field, 'Stays at the top');
    await expect.poll(async () => (await content(page)).find((n) => n.props.id === 'site-header')!.props.headerScroll).toBe('sticky');
    await choose(field, 'Hides on scroll down');
    await expect.poll(async () => (await content(page)).find((n) => n.props.id === 'site-header')!.props.headerScroll).toBe('autoHide');
  });

  test('is not offered for another container', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const other = node('Stack', { id: 'other-box', as: 'div', padding: '20px' }, [node('Text', { id: 'other-text', text: 'Other' })]);
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header', padding: '20px' }, [node('SiteHeader', { id: 'hd', items: MENU })]), other, footer]);
    await open.canvas.locator('[data-puck-component="other-box"]').click({ position: { x: 3, y: 3 }, force: true });
    await expect(page.locator('[data-field="direction"]')).toBeVisible();
    await expect(page.locator('[data-field="headerScroll"]')).toHaveCount(0);
  });
});
