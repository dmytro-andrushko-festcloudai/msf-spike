import { expect, test, type Page } from '@playwright/test';
import { choose, openEditor, optionsOf, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>, children?: TreeNode[]): TreeNode => ({ type, props: { ...props, ...(children ? { children } : {}) } as TreeNode['props'] });

const content = (page: Page) => page.evaluate(() => (window as unknown as { __api: { appState: { data: { content: TreeNode[] } } } }).__api.appState.data.content);
const headerChildren = async (page: Page) => (await content(page)).find((n) => n.props.id === 'site-header')!.props.children ?? [];

test.describe('choices in plain words', () => {
  test('the header layout shows sentences and stores the layout name', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, [node('Stack', { id: 'site-header', as: 'header' }, [node('SiteHeader', { id: 'hd', layout: 'classic' })])]);
    await open.canvas.locator('[data-puck-component="hd"]').click({ position: { x: 3, y: 3 }, force: true });

    const layout = page.locator('[data-field="layout"]');
    await expect(layout.getByRole('combobox')).toBeVisible();
    const shown = await optionsOf(layout);
    expect(shown).toEqual(['Logo on the left, menu next to it', 'Logo in the middle, menu underneath', 'Logo in the middle, menu on both sides', 'Logo and a menu button only']);
    for (const raw of ['classic', 'centered', 'split', 'minimal']) expect(shown).not.toContain(raw);

    await choose(layout, 'Logo in the middle, menu underneath');
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).layout).toBe('centered');
    await choose(layout, 'Logo in the middle, menu on both sides');
    await expect.poll(async () => ((await headerChildren(page))[0].props as Record<string, unknown>).layout).toBe('split');
  });

  test('the footer layout shows sentences, and the legal links are offered only for the one-row layout', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, [node('Stack', { id: 'site-footer', as: 'footer' }, [node('SiteFooter', { id: 'ft', layout: 'columns' })])]);
    await open.canvas.locator('[data-puck-component="ft"]').click({ position: { x: 3, y: 3 }, force: true });

    const layout = page.locator('[data-field="layout"]');
    await expect(layout.getByRole('combobox')).toBeVisible();
    const shown = await optionsOf(layout);
    expect(shown).toEqual(['Several columns', 'One simple column', 'Logo, links and contacts in one row']);
    for (const raw of ['columns', 'simple', 'wide']) expect(shown).not.toContain(raw);
    await expect(page.locator('[data-field="legalLinks"]')).toHaveCount(0);

    await choose(layout, 'Logo, links and contacts in one row');
    const footerProps = async () => (await content(page)).find((n) => n.props.id === 'site-footer')!.props.children![0].props as Record<string, unknown>;
    await expect.poll(async () => (await footerProps()).layout).toBe('wide');
    await expect(page.locator('[data-field="legalLinks"]')).toBeVisible();
    await expect(page.locator('[data-field="legalLinks"]')).toContainText('Legal links');
    await expect(page.locator('[data-field-hint="legalLinks"]')).toHaveText('Shown at the bottom, for example your terms and privacy policy');
    await expect(open.canvas.locator('[data-layout="wide"]').first()).toBeVisible();
  });
});
