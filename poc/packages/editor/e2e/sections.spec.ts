import { expect, test } from '@playwright/test';
import { openEditor, openSite } from './support/fixture';

const SECTIONS = ['Hero section', 'Features section', 'Image and text section', 'Call to action section', 'Text section', 'Contact form section'];

test('the Add panel offers the six sections', async ({ page }) => {
  await openEditor(page, []);
  for (const name of SECTIONS) await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
});

test('the feature cards go from three columns to two to one, and never widen the screen', async ({ page }) => {
  const shown: Record<number, { columns: number; overflow: boolean }> = {};
  for (const width of [1280, 900, 390]) {
    const site = await openSite(page, 'all', width);
    const card = site.getByText('Fast delivery', { exact: true }).first();
    await expect(card).toBeVisible();
    shown[width] = await card.evaluate((el) => {
      let grid: HTMLElement | null = el.parentElement;
      while (grid && getComputedStyle(grid).display !== 'grid') grid = grid.parentElement;
      const section = grid!.parentElement!;
      return { columns: getComputedStyle(grid!).gridTemplateColumns.split(' ').length, overflow: section.scrollWidth > section.clientWidth };
    });
    await site.close();
  }
  expect(shown[1280]).toEqual({ columns: 3, overflow: false });
  expect(shown[900]).toEqual({ columns: 2, overflow: false });
  expect(shown[390]).toEqual({ columns: 1, overflow: false });
});

test('the hero has less space above its heading on a phone', async ({ page }) => {
  const top: number[] = [];
  for (const width of [1280, 390]) {
    const site = await openSite(page, 'all', width);
    const title = site.getByText('Welcome to our store', { exact: true }).first();
    await expect(title).toBeVisible();
    top.push(await title.evaluate((el) => {
      let band: HTMLElement = el.parentElement!;
      while (band && getComputedStyle(band).backgroundColor === 'rgba(0, 0, 0, 0)') band = band.parentElement!;
      return el.getBoundingClientRect().top - band.getBoundingClientRect().top;
    }));
    await site.close();
  }
  expect(top[1]!).toBeLessThan(top[0]!);
});
