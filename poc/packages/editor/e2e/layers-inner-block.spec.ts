import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>, children?: TreeNode[]): TreeNode => ({ type, props: { ...props, ...(children ? { children } : {}) } as TreeNode['props'] });

const TREE: TreeNode[] = [
  node('Stack', { id: 'site-header', as: 'header' }, [node('SiteHeader', { id: 'site-header-block', layout: 'classic' })]),
  node('Text', { id: 'body', text: 'Body' }),
  node('Stack', { id: 'site-footer', as: 'footer' }, [node('SiteFooter', { id: 'site-footer-block' })]),
];

test.describe('the ready header and footer blocks in Layers', () => {
  test('have a row under Header and Footer that selects the block', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const open = await openEditor(page, TREE);
    await page.getByTestId('rail:outline').click();
    const layers = page.locator('.msf-layers');
    const header = layers.getByTestId('layers:site-header-block');
    const footer = layers.getByTestId('layers:site-footer-block');
    await expect(header).toHaveText('Site header');
    await expect(footer).toHaveText('Site footer');

    await header.click();
    await expect(header).toHaveAttribute('aria-pressed', 'true');
    await expect(layers.locator('.msf-layers__inner[data-selected]')).toHaveCount(1);
    await expect(page.locator('[data-field="layout"]').getByRole('combobox')).toBeVisible();
    await expect(open.canvas.locator('[data-puck-component="site-header-block"]')).toBeVisible();

    await footer.click();
    await expect(footer).toHaveAttribute('aria-pressed', 'true');
    await expect(header).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-field="layout"]').getByRole('combobox')).toBeVisible();
  });

  test('keep the Global rows: selecting the zone and the eye still work', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    await openEditor(page, TREE);
    await page.getByTestId('rail:outline').click();
    const layers = page.locator('.msf-layers');
    await expect(layers.locator('.msf-layers__global')).toHaveCount(2);

    await layers.locator('.msf-layers__global').first().locator('.msf-layers__name').click();
    await expect(layers.locator('.msf-layers__global[data-selected]')).toHaveCount(1);
    await expect(layers.locator('.msf-layers__inner[data-selected]')).toHaveCount(0);

    await page.getByTestId('layers:header-visibility').click();
    await expect(layers.locator('.msf-layers__global[data-hidden]')).toHaveCount(1);
    await expect(layers.getByTestId('layers:site-header-block')).toBeVisible();
    await page.getByTestId('layers:header-visibility').click();
    await expect(layers.locator('.msf-layers__global[data-hidden]')).toHaveCount(0);
  });
});
