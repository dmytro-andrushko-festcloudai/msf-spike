import { withoutVisuallyHidden } from './css-test-utils';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DICTIONARY } from '../i18n/dictionary';
import { LanguageMenu } from './language-menu';
import { SiteHeader } from './site-header';

const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<link[^>]*>/g, '');
const withoutNoscript = (html: string) => html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
const ITEMS = [
  { label: 'Shop', href: '/catalog' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];
const LANGUAGES = [
  { locale: 'en', href: '/start' },
  { locale: 'uk', href: '/uk/start' },
];
const LOGO = '/media/t1/websites/w1/logo.png';
const render = (props: Record<string, unknown> = {}) => noStyle(renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} languages={LANGUAGES} locale="en" siteName="Clay Shop" {...props} />));
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]);

describe('SiteHeader on the server', () => {
  it('draws the logo link, the desktop menu as nav, ul, li, a with every item, and the language links', () => {
    const html = render();
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*aria-label="Clay Shop"/);
    expect(html).toMatch(/<nav [^>]*aria-label="Main menu"[^>]*><ul[^>]*>(<li><a href="\/catalog">Shop<\/a><\/li><li><a href="\/about">About<\/a><\/li><li><a href="\/contact">Contact<\/a><\/li>)<\/ul><\/nav>/);
    expect(html).toContain('lang="uk"');
    expect(html.toLowerCase()).toContain('hreflang="uk"');
    expect(html).toContain('>Українська<'); // uk-input
  });

  it('draws every menu link once on the server: the panel of the burger is not there until it is opened', () => {
    const html = render();
    for (const item of ITEMS) expect(hrefs(html).filter((h) => h === item.href), item.href).toHaveLength(1);
    expect(html).not.toContain('role="dialog"');
  });

  it('puts the logo, the menu and the right part in this order for every layout', () => {
    for (const layout of ['classic', 'centered', 'minimal']) {
      const html = render({ layout, showCart: true, cta: { label: 'Order', href: '/catalog' } }).replace(/hrefLang/g, 'hreflang');
      expect(html, layout).toContain(`data-layout="${layout}"`);
      const at = (needle: string | RegExp) => html.search(needle);
      expect(at('aria-label="Clay Shop"'), layout).toBeLessThan(at('aria-label="Main menu"'));
      expect(at('aria-label="Main menu"'), layout).toBeLessThan(at('hreflang'));
      expect(at('hreflang'), layout).toBeLessThan(at('>Order<'));
      expect(at('>Order<'), layout).toBeLessThan(at('href="/cart"'));
      expect(at('href="/cart"'), layout).toBeLessThan(at('aria-label="Open menu"'));
    }
  });

  it('falls back to the classic layout for a value it does not know', () => {
    expect(render({ layout: 'sideways' })).toContain('data-layout="classic"');
  });

  it('has no burger and no menu without items, and does not hide the rest of the header', () => {
    const html = render({ items: [], cta: { label: 'Order', href: '/catalog' } });
    expect(html).not.toContain('aria-label="Open menu"');
    expect(html).not.toContain('aria-label="Main menu"');
    expect(html).toContain('data-menu="none"');
    expect(html).toContain('>Order<');
  });

  it('has a burger button with a translated name and a closed state when there are items', () => {
    const html = render();
    expect(html).toMatch(/<button[^>]*aria-label="Open menu"[^>]*aria-expanded="false"|<button[^>]*aria-expanded="false"[^>]*aria-label="Open menu"/);
    expect(render({ locale: 'uk' })).toContain(`aria-label="${DICTIONARY.uk.openMenu}"`);
    expect(render({ locale: 'pl' })).toContain(`aria-label="${DICTIONARY.pl.openMenu}"`);
  });

  it('links the logo and the name to the home page of the current language, not to an address from the props', () => {
    expect(hrefs(render({ locale: 'en' }))[0]).toBe('/');
    expect(hrefs(render({ locale: 'uk', pathPrefix: '/uk' }))[0]).toBe('/uk');
    expect(render({ logoSrc: LOGO, logoAlt: 'Clay Shop logo', href: 'https://evil.example' })).not.toContain('evil.example');
  });

  it('draws the site name when there is no picture, and the picture from the library when there is one', () => {
    expect(render()).toMatch(/<a [^>]*aria-label="Clay Shop"[^>]*><span[^>]*>Clay Shop<\/span><\/a>/);
    const html = render({ logoSrc: LOGO, logoAlt: 'Clay Shop logo', logoHeight: 56 });
    expect(html).toMatch(/<img [^>]*src="\/media\/t1\/websites\/w1\/logo\.png"[^>]*alt="Clay Shop logo"/);
    expect(html).toContain('height:56px');
    expect(html).not.toMatch(/<span[^>]*>Clay Shop<\/span>/);
  });

  it('draws the name instead of a picture that is not from the library, and keeps the logo height in range', () => {
    expect(render({ logoSrc: 'https://evil.example/logo.png', logoAlt: 'x' })).not.toContain('<img');
    expect(render({ logoSrc: LOGO, logoAlt: 'x', logoHeight: 5000 })).toContain('height:96px');
    expect(render({ logoSrc: LOGO, logoAlt: 'x', logoHeight: 1 })).toContain('height:16px');
  });

  it('puts the media origin in front of the logo for an editor on another origin', () => {
    expect(render({ logoSrc: LOGO, logoAlt: 'x', mediaBase: 'https://shop.example' })).toContain('src="https://shop.example/media/t1/websites/w1/logo.png"');
  });

  it('shows the language links only for two languages or more, and not when switched off', () => {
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

  it('draws the cart as a link with the language prefix and no counter in the server HTML', () => {
    expect(render({ showCart: true })).toMatch(/<a [^>]*href="\/cart"/);
    expect(render({ showCart: true, pathPrefix: '/uk', locale: 'uk' })).toMatch(/<a [^>]*href="\/uk\/cart"/);
    expect(render({ showCart: true })).not.toMatch(/Items in cart|data-cart-count/);
    expect(render()).not.toContain('/cart');
  });

  it('draws the button as a plain link, and opens a new tab only when asked, safely', () => {
    const html = render({ cta: { label: 'Order now', href: '/catalog' } });
    expect(html).toMatch(/<a [^>]*href="\/catalog"[^>]*>Order now<\/a>/);
    expect(html).not.toContain('target=');
    const blank = render({ cta: { label: 'Order now', href: 'https://example.com/x', newTab: true } });
    expect(blank).toMatch(/<a [^>]*target="_blank"[^>]*rel="noopener noreferrer"|<a [^>]*rel="noopener noreferrer"[^>]*target="_blank"/);
  });

  it('draws a button with an action as nothing: only a link is allowed', () => {
    const html = render({ cta: { label: 'Buy', action: 'addToCart', href: '/x' } });
    expect(html).not.toContain('<button type="submit"');
    expect(html).not.toContain('data-action');
  });

  it('shows markup in a label as text and leaves out an unsafe address', () => {
    const html = render({ items: [{ label: '<script>alert(1)</script>', href: '/x' }, { label: 'Bad', href: 'javascript:alert(1)' }], cta: { label: '<img src=x onerror=alert(1)>', href: '/y' } });
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('>Bad<');
  });

  it('leaves out an address with a user name, in the menu and in the button', () => {
    const html = render({ items: [...ITEMS, { label: 'Phish', href: 'https://user@host.example/x' }], cta: { label: 'Go', href: 'https://user@host.example/y' } });
    expect(html).not.toContain('user@');
    expect(html).toContain('href="/catalog"');
  });

  it('draws no inline script', () => {
    expect(render({ showCart: true })).not.toContain('<script');
  });

  it('shows an example with two languages in the editor, as the Language Switcher does', () => {
    const html = render({ editor: true, languages: undefined }).replace(/hrefLang/g, 'hreflang');
    expect(html).toContain('hreflang="uk"');
    expect(html).toContain('hreflang="en"');
    expect(render({ editor: false, languages: undefined })).not.toMatch(/hreflang/i);
  });

  it('draws the menu button as a plain picture in the editor, so the canvas keeps its focus', () => {
    const html = render({ editor: true });
    expect(html).not.toContain('aria-haspopup');
  });

  it('keeps the logo link named when there is neither a picture nor a site name', () => {
    const html = render({ siteName: undefined, locale: 'en' });
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*aria-label="Home"/);
    expect(render({ siteName: undefined, locale: 'uk' })).toContain(`aria-label="${DICTIONARY.uk.home}"`);
  });

  it('shows a translated placeholder for the name in the editor when the site has none', () => {
    expect(render({ editor: true, siteName: undefined })).toContain('>Site name<');
    expect(render({ editor: true, siteName: undefined, locale: 'uk' })).toContain(`>${DICTIONARY.uk.siteNamePlaceholder}<`);
  });

  it('puts the style of the block on its root', () => {
    expect(render({ padding: { top: 8 } })).toMatch(/^<div id="hd" class="[^"]*"/);
  });

  describe('the split layout', () => {
    const links = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `Link${i + 1}`, href: `/p${i + 1}` }));
    const split = (props: Record<string, unknown> = {}) => render({ layout: 'split', ...props }).replace(/hrefLang/g, 'hreflang');
    const lists = (html: string) => [...html.matchAll(/<ul[^>]*>(.*?)<\/ul>/g)].map((m) => [...m[1]!.matchAll(/>(Link\d)</g)].map((x) => x[1])).filter((l) => l.length > 0);

    it('gives the left of the logo the extra link and the rest to the right', () => {
      const expected: Record<number, string[][]> = {
        0: [],
        1: [['Link1']],
        2: [['Link1'], ['Link2']],
        3: [['Link1', 'Link2'], ['Link3']],
        4: [['Link1', 'Link2'], ['Link3', 'Link4']],
        5: [['Link1', 'Link2', 'Link3'], ['Link4', 'Link5']],
      };
      for (const n of [0, 1, 2, 3, 4, 5]) expect(lists(split({ items: links(n) })), String(n)).toEqual(expected[n]);
    });

    it('keeps the DOM order of the screen: language, left links, logo, right links, button, cart, menu button', () => {
      const html = split({ items: links(4), showCart: true, cta: { label: 'Order', href: '/catalog' } });
      const at = (needle: string) => html.indexOf(needle);
      const order = ['hreflang', '>Link1<', '>Link2<', 'aria-label="Clay Shop"', '>Link3<', '>Link4<', '>Order<', 'href="/cart"', 'aria-label="Open menu"'];
      order.forEach((needle, i) => {
        expect(at(needle), needle).toBeGreaterThan(-1);
        if (i > 0) expect(at(needle), needle).toBeGreaterThan(at(order[i - 1]!));
      });
    });

    it('has one menu landmark and one logo link, and every link once', () => {
      const html = split({ items: links(5) });
      expect(html.match(/aria-label="Main menu"/g)).toHaveLength(1);
      expect(hrefs(html).filter((h) => h === '/')).toHaveLength(1);
      for (const item of links(5)) expect(hrefs(html).filter((h) => h === item.href), item.href).toHaveLength(1);
    });

    it('draws the logo and the actions without a menu, and no landmark', () => {
      const html = split({ items: [], showCart: true });
      expect(html).toContain('data-menu="none"');
      expect(html).toContain('aria-label="Clay Shop"');
      expect(html).toContain('href="/cart"');
      expect(html).not.toContain('aria-label="Main menu"');
    });

    it('brings the whole menu to the burger panel source in the original order: the same items prop', () => {
      const html = renderToStaticMarkup(<SiteHeader id="hd" layout="split" items={links(3)} locale="en" siteName="Clay Shop" />);
      expect(withoutNoscript(html).match(/href="\/p\d"/g)).toEqual(['href="/p1"', 'href="/p2"', 'href="/p3"']);
    });

    it('stays in the layout list of the stylesheet that collapses it on a tablet', () => {
      const css = readFileSync(new URL('./site-header.module.css', import.meta.url), 'utf8');
      expect(css).toContain("[data-layout='split']");
    });
  });

  describe('without script', () => {
    it('brings a noscript style that shows the menu in a column when the burger cannot open', () => {
      const html = noStyle(renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} locale="en" siteName="Clay Shop" />));
      expect(html).toMatch(/<noscript>/);
      const raw = renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} locale="en" siteName="Clay Shop" />);
      const css = /<noscript>(.*?)<\/noscript>/s.exec(raw)![1]!;
      expect(css).toContain('<style>');
      expect(css).toContain('@container msf (max-width: 1024px)');
      expect(css).toContain('data-header-burger');
      expect(css).not.toContain('<script');
      expect(css).not.toContain('&');
    });

    it('has no menu fallback without items', () => {
      expect(render({ items: [] })).not.toContain('data-header-burger');
    });

    it('keeps the menu links out of the noscript block, so they are not counted twice', () => {
      const html = renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} locale="en" siteName="Clay Shop" />);
      expect(/<noscript>(.*?)<\/noscript>/s.exec(html)![1]).not.toContain('<a ');
      expect(withoutNoscript(html).match(/href="\/catalog"/g)).toHaveLength(1);
    });
  });
});

describe('the dictionaries of the header', () => {
  it('have every text of the header in English, Ukrainian and Polish', () => {
    for (const key of ['mainMenu', 'menu', 'openMenu', 'closeMenu', 'cartCount', 'siteNamePlaceholder'] as const) {
      for (const locale of ['en', 'uk', 'pl'] as const) expect(DICTIONARY[locale][key], `${locale}.${key}`).toBeTruthy();
      expect(DICTIONARY.uk[key]).not.toBe(DICTIONARY.en[key]);
      // Polish says "Menu" as English does.
      if (key !== 'menu') expect(DICTIONARY.pl[key]).not.toBe(DICTIONARY.en[key]);
    }
  });
});

describe('the styles of the header', () => {
  const css = readFileSync(new URL('./site-header.module.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('never hide overflow, which would break a sticky header and cut off the panel of the burger', () => {
    expect(withoutVisuallyHidden(css)).not.toMatch(/overflow(-[xy])?\s*:\s*(hidden|clip)/);
  });

  it('let only the panel scroll, for a phone that is too short for it', () => {
    const outsidePanel = css.replace(/\n\.panel\s*\{[^}]*\}/, '');
    expect(outsidePanel).not.toMatch(/overflow(-[xy])?\s*:\s*(auto|scroll)/);
  });

  it('change layout at the container breakpoints of the editor, not at the width of the screen', () => {
    expect(css).toContain('@container msf (max-width: 1024px)');
    expect(css).toContain('@container msf (max-width: 640px)');
    expect(css).not.toMatch(/@media\s*\(\s*(max|min)-width/);
  });

  it('give the header its own stacking level, with the backdrop under the panel', () => {
    expect(css).toMatch(/\.root\s*\{[^}]*z-index:\s*1[;\s]/s);
    const z = (name: string) => Number(new RegExp(`\\.${name}\\s*\\{[^}]*z-index:\\s*(\\d+)`, 's').exec(css)![1]);
    expect(z('backdrop')).toBeLessThan(z('panel'));
  });

  it('put the panel under the header, positioned from the measured bottom of the header in the popup host', () => {
    expect(css).toMatch(/\.panel\s*\{[^}]*position:\s*absolute[^}]*top:\s*var\(--msf-header-bottom,\s*0px\)/s);
    expect(css).toMatch(/\.backdrop\s*\{[^}]*position:\s*absolute[^}]*top:\s*var\(--msf-header-bottom,\s*0px\)[^}]*bottom:\s*0/s);
  });
});

describe('the list of language links that is not displayed', () => {
  it('is hidden by a style of the block, not by the hidden attribute, which the page stylesheet forces with !important and so no-script could not undo', () => {
    const css = readFileSync(new URL('./language-menu.module.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.links\s*\{\s*display:\s*none;?\s*\}/);
    const html = renderToStaticMarkup(<LanguageMenu languages={LANGUAGES} locale="en" />);
    expect(html).not.toMatch(/<nav[^>]* hidden/);
  });
});

describe('SiteHeader over the first section', () => {
  const marker = (html: string) => html.match(/data-overlay="([^"]*)"/)?.[1];

  it('is an ordinary header by default, for a missing, off or unknown value', () => {
    for (const props of [{}, { overlay: 'off' }, { overlay: 'fixed' }, { overlay: 'all; position: fixed' }, { overlay: true }, { overlay: 'home' }]) {
      const html = render(props);
      expect(html, JSON.stringify(props)).not.toContain('data-overlay');
    }
    expect(render({ overlay: 'home', home: false })).not.toContain('data-overlay');
  });

  it('lies over the first section on every page with "all", and on the home page only with "home"', () => {
    expect(marker(render({ overlay: 'all' }))).toBe('light');
    expect(marker(render({ overlay: 'all', home: false }))).toBe('light');
    expect(marker(render({ overlay: 'home', home: true }))).toBe('light');
  });

  it('takes the text colour from the two values only, light when unknown', () => {
    expect(marker(render({ overlay: 'all', textColor: 'dark' }))).toBe('dark');
    for (const textColor of ['red', '#000', 'DARK', undefined, 3]) expect(marker(render({ overlay: 'all', textColor })), String(textColor)).toBe('light');
  });

  it('is drawn transparent from the server, so the home page does not flash in a wrong state', () => {
    const html = render({ overlay: 'home', home: true });
    expect(html).toContain('data-overlay="light"');
    expect(html).not.toContain('data-solid');
    expect(render({ overlay: 'home', home: false })).not.toBe(html);
  });

  it('shows the effect on the editor canvas, where the page is not known', () => {
    expect(marker(render({ overlay: 'home', editor: true }))).toBe('light');
    expect(marker(render({ overlay: 'all', textColor: 'dark', editor: true }))).toBe('dark');
    expect(render({ overlay: 'off', editor: true })).not.toContain('data-overlay');
  });

  it('hands the script what it must do after scrolling: the default and any unknown value become solid', () => {
    const solid = (afterScroll?: unknown) => renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} overlay="all" afterScroll={afterScroll as string} />);
    expect(solid()).toContain('data-overlay');
    expect(readFileSync(new URL('./site-header.tsx', import.meta.url), 'utf8')).toContain("solidOnScroll={after === 'solid'}");
  });

  it('keeps the header readable without script, and adds no inline style from the values', () => {
    const html = renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} overlay="all" textColor="dark" />);
    const noscript = html.match(/<noscript><style>([^<]*)<\/style>/)![1]!;
    expect(noscript).toMatch(/\{position:relative !important;background:var\(--color-bg\);color:var\(--color-text\)\}/);
    expect(noscript).toMatch(/#site-header:has\(> \[data-site-header\][^{]*\{height:auto;min-height:0;max-height:none\}/);
    const plain = renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} />);
    expect(plain).not.toContain('data-overlay');
    expect(noStyle(html)).not.toMatch(/style="[^"]*(position|z-index|top|color)/);
  });

  it('keeps the position, the stacking and the colours in the block stylesheet behind the two values', () => {
    const css = readFileSync(new URL('./site-header.module.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.root\[data-overlay\]\s*\{[^}]*position:\s*absolute !important/);
    expect(css).toMatch(/\.root\[data-overlay='light'\]\s*\{[^}]*color:\s*#fff/);
    expect(css).toMatch(/\.root\[data-overlay='dark'\]\s*\{[^}]*color:\s*#111/);
    expect(css).toMatch(/\.root\[data-overlay\]\[data-solid='true'\]\s*\{[^}]*var\(--color-bg\)[^}]*var\(--color-text\)/s);
    expect(css).toMatch(/\.root\[data-overlay\]\[data-scrolled='true'\]:not\(\[data-after='fade'\]\)\s*\{[^}]*box-shadow:\s*0 4px 16px var\(--header-shadow-color\)/);
    expect(css).toMatch(/:has\(> \[data-site-header\]\[data-overlay\]\)\s*\{[^}]*height:\s*0/);
  });
});

describe('SiteHeader that fades out after scrolling', () => {
  const html = (props: Record<string, unknown>) => renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} overlay="all" afterScroll="fade" {...props} />);

  it('marks the mode and hands the colour to the stylesheet as one custom property, only for a valid colour', () => {
    expect(html({})).toContain('data-after="fade"');
    expect(html({})).not.toContain('--header-fade');
    expect(html({ fadeColor: '#2e0102' })).toContain('style="--header-fade:#2e0102"');
    expect(html({ fadeColor: 'var(--color-primary-default)' })).toContain('--header-fade:var(--color-primary-default)');
    for (const bad of ['red', 'url(https://evil.test/x)', '#2e0102;background:url(x)', 'var(--x)', '"><script>']) {
      const out = html({ fadeColor: bad });
      expect(out, bad).not.toContain('--header-fade');
      expect(out, bad).not.toContain('evil.test');
    }
  });

  it('takes no colour in the other modes or without the overlay', () => {
    expect(html({ afterScroll: 'solid', fadeColor: '#2e0102' })).not.toContain('--header-fade');
    expect(renderToStaticMarkup(<SiteHeader id="hd" items={ITEMS} afterScroll="fade" fadeColor="#2e0102" />)).not.toContain('--header-fade');
    expect(html({ afterScroll: 'melt' })).toContain('data-after="solid"');
  });

  it('draws the gradient from the block stylesheet only, without a shadow, and not over a solid bar', () => {
    const css = readFileSync(new URL('./site-header.module.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\[data-after='fade'\]\[data-scrolled='true'\]:not\(\[data-solid='true'\]\)\s*\{[^}]*linear-gradient\(to bottom, var\(--header-fade, var\(--header-fade-default\)\), color-mix\(in srgb, var\(--header-fade, var\(--header-fade-default\)\) 0%, transparent\)\)/);
    expect(css).toMatch(/--header-fade-default:\s*var\(--color-text\)/);
    expect(css).toMatch(/--header-fade-default:\s*var\(--color-bg\)/);
    expect(css).toMatch(/\[data-scrolled='true'\]:not\(\[data-after='fade'\]\)\s*\{[^}]*box-shadow/);
  });
});

describe('SiteHeader without an id', () => {
  it('is not drawn over the section, since nothing could make it solid on scroll', () => {
    expect(renderToStaticMarkup(<SiteHeader id={undefined as unknown as string} items={ITEMS} overlay="all" />)).not.toContain('data-overlay');
  });
});
