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
