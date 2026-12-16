import { expect, test, type Page } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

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
    await expect(page.locator('[data-field="layout"] select')).toBeVisible();
  });

  test('keeps the menu, the button and the switches when the layout changes', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const header = node('SiteHeader', { id: 'hd', layout: 'classic', items: MENU, cta: BUTTON, showCart: true, showLanguageSwitcher: false });
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header' }, [header]), body, footer]);
    await open.canvas.locator('[data-puck-component="hd"]').click({ position: { x: 3, y: 3 }, force: true });

    const layout = page.locator('[data-field="layout"] select');
    await expect(layout).toBeVisible();
    await layout.selectOption({ label: 'centered' });
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).layout).toBe('centered');
    await layout.selectOption({ label: 'minimal' });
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
