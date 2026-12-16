import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildPuckConfig } from '../config';

const render = (ctx: Record<string, unknown>, props: Record<string, unknown> = {}) => {
  const config = buildPuckConfig({ editor: false, ...ctx });
  const component = (config.components as Record<string, { render: (p: Record<string, unknown>) => React.ReactElement }>).SiteHeader!;
  return renderToStaticMarkup(component.render({ id: 'hd', items: [{ label: 'Shop', href: '/uk/catalog' }], showCart: true, ...props }));
};

describe('SiteHeader in the page config', () => {
  it('gets the languages, the language, the site name and the prefix of the page from the host', () => {
    const html = render({
      languages: [
        { locale: 'uk', href: '/about' },
        { locale: 'en', href: '/en/about' },
      ],
      locale: 'uk',
      siteName: 'Глиняна крамниця', // uk-input
      pathPrefix: '/uk',
    });
    expect(html).toMatch(/<a [^>]*href="\/uk"[^>]*aria-label="Глиняна крамниця"/); // uk-input
    expect(html).toContain('href="/uk/cart"');
    expect(html).toContain('aria-label="Головне меню"'); // uk-input
    expect(html).toContain('lang="en"');
  });

  it('takes the media origin of an editor on another origin for the logo', () => {
    const html = render({ mediaBase: 'https://shop.example' }, { logoSrc: '/media/t1/websites/w1/logo.png', logoAlt: 'Logo' });
    expect(html).toContain('src="https://shop.example/media/t1/websites/w1/logo.png"');
  });

  it('shows the editor an example with two languages', () => {
    const config = buildPuckConfig({ editor: true });
    const component = (config.components as Record<string, { render: (p: Record<string, unknown>) => React.ReactElement }>).SiteHeader!;
    expect(renderToStaticMarkup(component.render({ id: 'hd', items: [] }))).toMatch(/hrefLang="uk"/);
  });
});

describe('SiteHeader over the first section in the page config', () => {
  const html = (ctx: Record<string, unknown>) => render(ctx, { overlay: 'home' });

  it('lies over the first section on the home page only, as the host says', () => {
    expect(html({ home: true })).toContain('data-overlay="light"');
    expect(html({ home: false })).not.toContain('data-overlay');
    expect(html({})).not.toContain('data-overlay');
  });

  it('offers the after-scroll choice in plain words', () => {
    const config = buildPuckConfig({ editor: false });
    const fields = (config.components as Record<string, { fields: Record<string, { options?: { label: string; value: string }[] }> }>).SiteHeader!.fields;
    expect(fields.afterScroll!.options).toEqual([
      { label: 'Becomes solid', value: 'solid' },
      { label: 'Stays transparent', value: 'transparent' },
      { label: 'Fades out', value: 'fade' },
    ]);
  });

  it('offers the choices in plain words in the editor panel', () => {
    const config = buildPuckConfig({ editor: false });
    const fields = (config.components as Record<string, { fields: Record<string, { options?: { label: string; value: string }[] }> }>).SiteHeader!.fields;
    expect(fields.overlay!.options).toEqual([
      { label: 'Off', value: 'off' },
      { label: 'Home page only', value: 'home' },
      { label: 'All pages', value: 'all' },
    ]);
    expect(fields.textColor!.options).toEqual([
      { label: 'Light', value: 'light' },
      { label: 'Dark', value: 'dark' },
    ]);
  });
});
