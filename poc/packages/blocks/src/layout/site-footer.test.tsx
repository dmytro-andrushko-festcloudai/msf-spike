import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DICTIONARY } from '../i18n/dictionary';
import { buildPuckConfig } from '../config';
import { SiteFooter } from './site-footer';

const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<link[^>]*>/g, '');
const withoutNoscript = (html: string) => html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
const COLUMNS = [
  { title: 'Shop', links: [{ label: 'Catalog', href: '/catalog' }, { label: 'Delivery', href: '/delivery' }] },
  { title: 'Company', links: [{ label: 'About', href: '/about' }] },
];
const LANGUAGES = [
  { locale: 'en', href: '/start' },
  { locale: 'uk', href: '/uk/start' },
];
const LOGO = '/media/t1/websites/w1/logo.png';
const raw = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<SiteFooter id="ft" columns={COLUMNS} languages={LANGUAGES} locale="en" siteName="Clay Shop" {...props} />);
const render = (props: Record<string, unknown> = {}) => noStyle(raw(props));
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]);

describe('SiteFooter on the server', () => {
  it('draws the site name as a link to the home page of the current language, with the about text', () => {
    const html = render({ about: 'Handmade ceramics.' });
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*aria-label="Clay Shop"[^>]*><span[^>]*>Clay Shop<\/span><\/a>/);
    expect(html).toContain('Handmade ceramics.');
    expect(hrefs(render({ locale: 'uk', pathPrefix: '/uk' }))[0]).toBe('/uk');
  });

  it('draws the logo from the library with its description, and the name instead of a picture that is not from the library', () => {
    const html = render({ logoSrc: LOGO, logoAlt: 'Clay Shop logo', logoHeight: 56 });
    expect(html).toMatch(/<img [^>]*src="\/media\/t1\/websites\/w1\/logo\.png"[^>]*alt="Clay Shop logo"/);
    expect(html).not.toMatch(/<span[^>]*>Clay Shop<\/span>/);
    expect(render({ logoSrc: 'https://evil.example/logo.png', logoAlt: 'x' })).not.toContain('<img');
    expect(render({ logoSrc: LOGO, logoAlt: 'x', mediaBase: 'https://shop.example' })).toContain('src="https://shop.example/media/t1/websites/w1/logo.png"');
    expect(render({ logoSrc: LOGO, logoAlt: 'x', logoHeight: 5000 })).toContain('height:96px');
  });

  it('keeps the logo link named when there is neither a picture nor a site name, and ignores an address in the props', () => {
    expect(render({ siteName: undefined })).toMatch(/<a [^>]*href="\/"[^>]*aria-label="Home"/);
    expect(render({ href: 'https://evil.example' })).not.toContain('evil.example');
  });

  it('draws each column with its title and its links as lists', () => {
    const html = render();
    expect(html).toMatch(/<nav [^>]*aria-label="Footer links"/);
    expect(html).toMatch(/Shop<\/h2><ul[^>]*><li><a href="\/catalog">Catalog<\/a><\/li><li><a href="\/delivery">Delivery<\/a><\/li><\/ul>/);
    expect(html).toMatch(/Company<\/h2><ul[^>]*><li><a href="\/about">About<\/a><\/li><\/ul>/);
  });

  it('does not draw a column without a usable link, and leaves out an unsafe or unnamed link', () => {
    const html = render({
      columns: [
        { title: 'Empty', links: [] },
        { title: 'Broken', links: [{ label: 'Bad', href: 'javascript:alert(1)' }, { label: '', href: '/x' }] },
        { title: 'Good', links: [{ label: 'Fine', href: '/fine' }, { label: 'Bad', href: '//evil.example' }] },
      ],
    });
    expect(html).not.toContain('>Empty<');
    expect(html).not.toContain('>Broken<');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('evil.example');
    expect(html).toContain('>Good<');
    expect(html).toContain('>Fine<');
  });

  it('draws no navigation without columns', () => {
    expect(render({ columns: [] })).not.toContain('aria-label="Footer links"');
    expect(render({ columns: undefined })).not.toContain('aria-label="Footer links"');
  });

  it('draws social links as icons named for the network, https only, with a safe rel', () => {
    const html = render({
      social: [
        { icon: 'instagram', href: 'https://instagram.com/clay' },
        { icon: 'facebook', href: 'http://facebook.com/clay' },
        { icon: 'tiktok', href: 'javascript:alert(1)' },
        { icon: 'linkedin', href: '/internal' },
        { icon: 'myspace', href: 'https://example.com' },
      ],
    });
    const link = /<a [^>]*aria-label="Instagram"[^>]*>/.exec(html)![0];
    expect(link).toContain('href="https://instagram.com/clay"');
    expect(link).toContain('rel="noopener noreferrer"');
    expect(html).toMatch(/<a [^>]*aria-label="Instagram"[^>]*><svg[^>]*aria-hidden="true"/);
    expect(html).not.toContain('Facebook');
    expect(html).not.toContain('TikTok');
    expect(html).not.toContain('LinkedIn');
    expect(html).not.toContain('myspace');
    expect(html).not.toContain('javascript:');
  });

  it('draws no social navigation without links', () => {
    expect(render({ social: [] })).not.toContain('Social networks');
  });

  it('draws the copyright line, and nothing without one', () => {
    expect(render({ copyright: '2026 Clay Shop' })).toContain('>2026 Clay Shop<');
    expect(render()).not.toContain('data-footer-copyright');
  });

  it('shows markup in any text as text', () => {
    const html = render({
      about: '<script>alert(1)</script>',
      copyright: '<img src=x onerror=alert(1)>',
      columns: [{ title: '<script>alert(2)</script>', links: [{ label: '<b onmouseover=x>y</b>', href: '/x' }] }],
    });
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img src');
    expect(html).not.toContain('<b ');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;script&gt;alert(2)&lt;/script&gt;');
  });

  it('draws no inline script', () => {
    expect(raw({ showContacts: true, site: { email: 'a@b.co' } })).not.toContain('<script');
  });

  describe('layouts', () => {
    it('marks the layout, falling back to columns for a value it does not know', () => {
      expect(render({ layout: 'simple' })).toContain('data-layout="simple"');
      expect(render({ layout: 'columns' })).toContain('data-layout="columns"');
      expect(render({ layout: 'sideways' })).toContain('data-layout="columns"');
      expect(render()).toContain('data-layout="columns"');
    });

    it('draws the same parts in both layouts, so a change of layout loses nothing', () => {
      const props = { about: 'About text', copyright: 'C 2026', social: [{ icon: 'instagram', href: 'https://instagram.com/c' }], site: { email: 'a@b.co' } };
      const parts = (html: string) => ['About text', 'C 2026', 'Catalog', 'Company', 'Instagram', 'a@b.co', 'hreflang'].filter((p) => html.replace(/hrefLang/g, 'hreflang').includes(p));
      expect(parts(render({ ...props, layout: 'simple' }))).toEqual(parts(render({ ...props, layout: 'columns' })));
      expect(parts(render({ ...props, layout: 'columns' }))).toHaveLength(7);
    });
  });

  describe('contacts', () => {
    it('draws the e-mail and the phone from the site settings as plain text', () => {
      const html = render({ site: { email: 'hello@clay.example', phone: '+380 44 000 00 00' } });
      expect(html).toContain('>hello@clay.example<');
      expect(html).toContain('>+380 44 000 00 00<');
      expect(html).not.toContain('mailto:');
      expect(html).not.toContain('tel:');
    });

    it('draws only what is filled in, and nothing when both are empty', () => {
      expect(render({ site: { email: 'hello@clay.example' } })).not.toContain('data-footer-phone');
      const none = render({ site: {} });
      expect(none).not.toContain('data-footer-contacts');
      expect(render({ site: { email: '  ', phone: '' } })).not.toContain('data-footer-contacts');
      expect(render({ site: undefined })).not.toContain('data-footer-contacts');
    });

    it('draws nothing when switched off', () => {
      expect(render({ showContacts: false, site: { email: 'hello@clay.example', phone: '1' } })).not.toContain('hello@clay.example');
    });

    it('shows markup in a contact as text', () => {
      const html = render({ site: { email: '<script>alert(1)</script>' } });
      expect(html).not.toContain('<script');
      expect(html).toContain('&lt;script&gt;');
    });

    it('shows the editor a hint where the contacts will be, so the switch has a visible effect', () => {
      expect(render({ editor: true, site: undefined })).toContain(DICTIONARY.en.contactsPlaceholder);
      expect(render({ editor: false, site: undefined })).not.toContain(DICTIONARY.en.contactsPlaceholder);
      expect(render({ editor: true, showContacts: false })).not.toContain(DICTIONARY.en.contactsPlaceholder);
      expect(render({ editor: true, site: { email: 'a@b.co' } })).not.toContain(DICTIONARY.en.contactsPlaceholder);
    });
  });

  describe('languages', () => {
    it('draws the same language menu as the header: a button, and the links in the server HTML', () => {
      const html = render().replace(/hrefLang/g, 'hreflang');
      expect(html).toMatch(/<button[^>]*aria-label="Language: English"/);
      expect(html).toContain('hreflang="uk"');
      expect(html).toContain('data-language-links');
    });

    it('shows them only for two languages or more, and not when switched off', () => {
      expect(render({ languages: [LANGUAGES[0]] })).not.toMatch(/hreflang/i);
      expect(render({ languages: undefined })).not.toMatch(/hreflang/i);
      expect(render({ showLanguageSwitcher: false })).not.toMatch(/hreflang/i);
    });

    it('leaves out a language link that is not an address of the site', () => {
      const html = render({ languages: [LANGUAGES[0], { locale: 'uk', href: 'javascript:alert(1)' }, { locale: 'pl', href: '//evil.example' }] });
      expect(html).not.toContain('javascript');
      expect(html).not.toContain('evil.example');
      expect(html).not.toMatch(/hreflang/i);
    });

    it('shows an example with two languages in the editor, as the header does', () => {
      const html = render({ editor: true, languages: undefined }).replace(/hrefLang/g, 'hreflang');
      expect(html).toContain('hreflang="uk"');
      expect(render({ editor: false, languages: undefined })).not.toMatch(/hreflang/i);
    });
  });

  it('draws every link once on the server, and the language links once as well', () => {
    const html = withoutNoscript(raw());
    for (const href of ['/catalog', '/delivery', '/about']) expect(hrefs(html).filter((h) => h === href), href).toHaveLength(1);
    expect(hrefs(html).filter((h) => h === '/uk/start')).toHaveLength(1);
  });

  it('translates its labels', () => {
    expect(render({ locale: 'uk' })).toContain(`aria-label="${DICTIONARY.uk.footer}"`);
    expect(render({ locale: 'pl' })).toContain(`aria-label="${DICTIONARY.pl.footer}"`);
    expect(render({ locale: 'uk', social: [{ icon: 'instagram', href: 'https://instagram.com/c' }] })).toContain(`aria-label="${DICTIONARY.uk.socialNetworks}"`);
  });

  it('puts the style of the block on its root', () => {
    expect(render({ padding: { top: 8 } })).toMatch(/^<div id="ft" class="[^"]*"/);
  });

  it('draws as a plain element of the page, with no landmark of its own that would repeat the footer zone', () => {
    expect(render()).not.toMatch(/<footer/);
  });
});

describe('the wide layout', () => {
  const LEGAL = [
    { label: 'Public offer', href: '/offer' },
    { label: 'Privacy policy', href: '/privacy' },
  ];
  const SOCIAL = [{ icon: 'instagram', href: 'https://instagram.com/clay' }];
  const wide = (props: Record<string, unknown> = {}) => render({ layout: 'wide', legalLinks: LEGAL, social: SOCIAL, copyright: '2026 Clay\nAll rights reserved', site: { phone: '+380 50 000 00 00', email: 'hi@clay.example' }, ...props });

  it('marks the layout and draws the logo, the columns, the contacts with the social links, and then the legal links, in that order', () => {
    const html = wide();
    expect(html).toContain('data-layout="wide"');
    const at = (needle: string) => html.indexOf(needle);
    const order = [at('aria-label="Clay Shop"'), at('aria-label="Footer links"'), at('data-footer-phone'), at('aria-label="Social networks"'), at('data-footer-copyright'), at('aria-label="Legal"')];
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('draws the legal links in their own navigation, named Legal, with safe addresses only', () => {
    const html = wide({ legalLinks: [...LEGAL, { label: 'Bad', href: 'javascript:alert(1)' }, { label: 'Evil', href: '//evil.example' }, { label: 'User', href: 'https://user@host.example/x' }, { label: '', href: '/x' }] });
    expect(html).toMatch(/<nav [^>]*aria-label="Legal"[^>]*><ul[^>]*><li><a href="\/offer">Public offer<\/a><\/li><li><a href="\/privacy">Privacy policy<\/a><\/li><\/ul><\/nav>/);
    for (const bad of ['javascript:', 'evil.example', 'user@host']) expect(html).not.toContain(bad);
  });

  it('draws no legal navigation without usable links, and no divider or bottom bar when both parts are empty', () => {
    for (const legalLinks of [undefined, [], [{ label: 'Bad', href: 'javascript:alert(1)' }]]) {
      const html = wide({ legalLinks });
      expect(html).not.toContain('aria-label="Legal"');
      expect(html).toContain('data-footer-copyright');
    }
    const none = wide({ legalLinks: [], copyright: undefined });
    expect(none).not.toContain('aria-label="Legal"');
    expect(none).not.toContain('data-footer-bottom');
  });

  it('draws the legal links alone when there is no copyright', () => {
    const html = wide({ copyright: undefined });
    expect(html).toContain('data-footer-bottom');
    expect(html).not.toContain('data-footer-copyright');
    expect(html).toContain('>Public offer<');
  });

  it('keeps the line break of a two-line copyright as text', () => {
    expect(wide()).toMatch(/data-footer-copyright="">2026 Clay\nAll rights reserved</);
    expect(wide({ copyright: '<b>x</b>' })).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('draws the legal links only in the wide layout', () => {
    for (const layout of ['columns', 'simple']) expect(render({ layout, legalLinks: LEGAL })).not.toContain('Public offer');
  });

  it('draws the phone and the social links, and no description of its own beyond the one under the logo', () => {
    const html = wide({ about: 'Handmade.' });
    expect(html).toContain('>+380 50 000 00 00<');
    expect(html).toContain('>hi@clay.example<');
    expect(html).toContain('Handmade.');
    expect(wide({ showContacts: false })).not.toContain('data-footer-phone');
  });

  it('leaves empty parts out: no columns, no contacts, no social links', () => {
    const html = wide({ columns: [], social: [], site: undefined });
    expect(html).not.toContain('aria-label="Footer links"');
    expect(html).not.toContain('data-footer-contacts');
    expect(html).not.toContain('aria-label="Social networks"');
    expect(html).toContain('aria-label="Legal"');
  });

  it('keeps every id unique and every link once', () => {
    const html = wide();
    const ids = [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const list = hrefs(html);
    for (const href of ['/offer', '/privacy', '/catalog', 'https://instagram.com/clay']) expect(list.filter((h) => h === href)).toHaveLength(1);
  });

  it('keeps the other layouts as they were', () => {
    const props = { about: 'About text', copyright: 'C 2026', social: SOCIAL, site: { email: 'a@b.co' } };
    for (const layout of ['columns', 'simple']) {
      const html = render({ ...props, layout });
      expect(html).not.toContain('data-footer-bottom');
      expect(html).not.toContain('aria-label="Legal"');
    }
  });
});

describe('the wide layout styles', () => {
  const css = readFileSync(new URL('./site-footer.module.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  it('puts the columns in one row, and stacks the parts on a tablet and a phone', () => {
    expect(css).toMatch(/\.wideColumns\s*\{[^}]*grid-auto-flow:\s*column/s);
    expect(css).toMatch(/\.bottom\s*\{[^}]*border-top:/s);
    const tablet = /@container msf \(max-width: 1024px\)\s*\{([\s\S]*?)\n\}/.exec(css)![1]!;
    expect(tablet).toMatch(/wideColumns[^}]*repeat\(2,/s);
    const phone = /@container msf \(max-width: 640px\)\s*\{([\s\S]*?)\n\}/.exec(css)![1]!;
    expect(phone).toMatch(/wideColumns[^}]*minmax\(0,\s*1fr\)\s*;/s);
  });
  it('gives the legal links a tap target of at least 44px', () => {
    expect(css).toMatch(/\.legal a\s*\{[^}]*min-height:\s*2\.75rem/s);
  });
});

describe('the footer links that carry a user name', () => {
  it('draws no link with a user name in the address, in a column or in the social links', () => {
    const html = render({
      columns: [{ title: 'T', links: [{ label: 'Bad', href: 'https://user@host.example/x' }, { label: 'Good', href: 'https://host.example/x' }] }],
      social: [{ icon: 'instagram', href: 'https://user@instagram.com/c' }],
    });
    expect(html).not.toContain('user@');
    expect(html).toContain('href="https://host.example/x"');
  });
});

describe('the editor hint of the footer contacts', () => {
  it('tells where the contacts are set, in every language', () => {
    expect(DICTIONARY.en.contactsPlaceholder).toContain('Site settings');
    expect(render({ editor: true, site: undefined })).toContain('Site settings');
  });
});

describe('the dictionaries of the footer', () => {
  it('name the footer navigation as footer links', () => {
    expect(DICTIONARY.en.footer).toBe('Footer links');
    expect(DICTIONARY.uk.footer).not.toBe('Підвал');  // uk-input
    expect(DICTIONARY.pl.footer).not.toBe('Stopka');
  });

  it('have every text in English, Ukrainian and Polish', () => {
    for (const key of ['footer', 'socialNetworks', 'contacts', 'contactsPlaceholder', 'legal'] as const) {
      for (const locale of ['en', 'uk', 'pl'] as const) {
        expect(DICTIONARY[locale][key], `${locale}.${key}`).toBeTruthy();
        if (locale !== 'en') expect(DICTIONARY[locale][key], `${locale}.${key}`).not.toBe(DICTIONARY.en[key]);
      }
    }
  });
});

describe('SiteFooter in the page config', () => {
  const component = (ctx: Record<string, unknown>) => (buildPuckConfig({ editor: false, ...ctx }).components as Record<string, { render: (p: Record<string, unknown>) => React.ReactElement }>).SiteFooter!;

  it('gets the contacts, the languages, the language, the site name, the media origin and the prefix from the host', () => {
    const html = renderToStaticMarkup(
      component({
        site: { email: 'hello@clay.example', phone: '+1 555' },
        languages: [
          { locale: 'uk', href: '/about' },
          { locale: 'en', href: '/en/about' },
        ],
        locale: 'uk',
        siteName: 'Clay Shop',
        pathPrefix: '/uk',
        mediaBase: 'https://shop.example',
      }).render({ id: 'ft', logoSrc: LOGO, logoAlt: 'Logo', columns: COLUMNS }),
    );
    expect(html).toContain('>hello@clay.example<');
    expect(html).toMatch(/<a [^>]*href="\/uk"[^>]*aria-label="Clay Shop"/);
    expect(html).toContain('src="https://shop.example/media/t1/websites/w1/logo.png"');
    expect(html).toContain('lang="en"');
    expect(html).toContain(`aria-label="${DICTIONARY.uk.footer}"`);
  });

  it('shows the editor an example with two languages', () => {
    expect(renderToStaticMarkup(component({ editor: true }).render({ id: 'ft' }))).toMatch(/hrefLang="uk"/);
  });
});

describe('the styles of the footer', () => {
  const css = readFileSync(new URL('./site-footer.module.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('never hide or clip anything, so the language list and a long text stay whole', () => {
    expect(css).not.toMatch(/overflow(-[xy])?\s*:\s*(hidden|clip|auto|scroll)/);
  });

  it('change layout at the container breakpoints of the editor, not at the width of the screen', () => {
    expect(css).toContain('@container msf (max-width: 1024px)');
    expect(css).toContain('@container msf (max-width: 640px)');
    expect(css).not.toMatch(/@media\s*\(\s*(max|min)-width/);
  });

  it('stack the columns into one on a tablet and a phone', () => {
    const tablet = /@container msf \(max-width: 1024px\)\s*\{([\s\S]*?)\n\}/.exec(css)![1]!;
    expect(tablet).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s*;/);
    expect(css).toMatch(/\.columns\s*\{[^}]*grid-template-columns:[^;]*repeat\(/s);
  });

  it('give the links and the social icons a tap target of at least 44px', () => {
    expect(/\.links a\s*\{[^}]*min-height:\s*2\.75rem/s.test(css)).toBe(true);
    expect(/\.socialLink\s*\{[^}]*min-width:\s*2\.75rem[^}]*min-height:\s*2\.75rem/s.test(css)).toBe(true);
  });

  it('wrap long words instead of pushing the page wider', () => {
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
