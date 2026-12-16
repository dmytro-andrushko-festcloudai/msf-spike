import { expect, test, type Page } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>, children?: TreeNode[]): TreeNode => ({ type, props: { ...props, ...(children ? { children } : {}) } as TreeNode['props'] });

const content = (page: Page) => page.evaluate(() => (window as unknown as { __api: { appState: { data: { content: TreeNode[] } } } }).__api.appState.data.content);
const headerChildren = async (page: Page) => (await content(page)).find((n) => n.props.id === 'site-header')!.props.children ?? [];

test.describe('choices in plain words', () => {
  test('the header layout shows sentences and stores the layout name', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header' }, [node('SiteHeader', { id: 'hd', layout: 'classic' })])]);
    await open.canvas.locator('[data-puck-component="hd"]').click({ position: { x: 3, y: 3 }, force: true });

    const layout = page.locator('[data-field="layout"] select');
    await expect(layout).toBeVisible();
    const shown = await layout.locator('option').evaluateAll((all) => all.map((o) => o.getAttribute('label') ?? o.textContent));
    expect(shown).toEqual(['Logo on the left, menu next to it', 'Logo in the middle, menu below', 'Logo and a menu button only']);
    for (const raw of ['classic', 'centered', 'minimal']) expect(shown).not.toContain(raw);

    await layout.selectOption({ label: 'Logo in the middle, menu below' });
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).layout).toBe('centered');
  });
});
