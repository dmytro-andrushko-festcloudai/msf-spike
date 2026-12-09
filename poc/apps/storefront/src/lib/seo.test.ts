import { describe, expect, it } from 'vitest';
import { buildMetadata } from './seo';

const none = { titleTemplate: '', description: '' };

describe('buildMetadata title', () => {
  it.each([
    ['Каталог', 'Кава', none, 'Каталог | Кава'],
    ['', 'Кава', none, 'Кава'],
    ['Каталог', 'Кава', { ...none, titleTemplate: '%page_title% — магазин' }, 'Каталог — магазин'],
    ['Каталог', 'Кава', { ...none, titleTemplate: 'Купити: %page_title%' }, 'Купити: Каталог'],
    ['', 'Кава', { ...none, titleTemplate: '%page_title% | Моя марка' }, 'Кава | Моя марка'],
    ['Каталог', 'Кава', { ...none, titleTemplate: 'Лише марка' }, 'Лише марка'],
  ])('page %j site %j seo %j -> %j', (pageTitle, siteName, seo, expected) => {
    expect(buildMetadata({ pageTitle, siteName, seo }).title).toBe(expected);
  });

  it('treats a missing page title as empty', () => {
    expect(buildMetadata({ pageTitle: undefined, siteName: 'Кава', seo: none }).title).toBe('Кава');
  });
});

describe('buildMetadata description', () => {
  it('prefers the page description, then the site default, then nothing', () => {
    const seo = { ...none, description: 'Сайт' };
    expect(buildMetadata({ pageTitle: 'a', pageDescription: 'Сторінка', siteName: 's', seo }).description).toBe('Сторінка');
    expect(buildMetadata({ pageTitle: 'a', pageDescription: '', siteName: 's', seo }).description).toBe('Сайт');
    expect(buildMetadata({ pageTitle: 'a', siteName: 's', seo }).description).toBe('Сайт');
    expect(buildMetadata({ pageTitle: 'a', siteName: 's', seo: none }).description).toBeUndefined();
  });
});

describe('buildMetadata values', () => {
  it('passes long and markup-like values through unchanged', () => {
    const long = 'я'.repeat(5000);
    const m = buildMetadata({ pageTitle: long, pageDescription: '<b>&"</b>', siteName: 's', seo: none });
    expect(m.title).toBe(`${long} | s`);
    expect(m.description).toBe('<b>&"</b>');
  });
});
