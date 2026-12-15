import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LanguageSwitcher } from './language-switcher';

const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<link[^>]*>/g, '');
const links = [
  { locale: 'uk', href: '/about' },
  { locale: 'en', href: '/en/about' },
  { locale: 'pl', href: '/pl' },
];
const render = (props: object = {}) => noStyle(renderToStaticMarkup(<LanguageSwitcher id="lang" languages={links} locale="en" {...props} />));

describe('LanguageSwitcher', () => {
  it('is a labelled navigation of plain links with the languages by name, not by code', () => {
    const html = render();
    expect(html).toMatch(/^<nav id="lang" aria-label="Language" class="[^"]*"><ul/);
    expect(html).toContain('<a href="/about"');
    expect(html).toContain('>Українська</a>'); // uk-input
    expect(html).toContain('>English</a>');
    expect(html).toContain('>Polski</a>');
    expect(html).not.toContain('>uk<');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onclick');
  });

  it('marks the current language and only that one', () => {
    const html = render();
    expect(html.match(/aria-current/g)).toHaveLength(1);
    expect(html).toMatch(/<a href="\/en\/about"[^>]*aria-current="true"[^>]*>English<\/a>/);
  });

  it('names each language to browsers and screen readers', () => {
    const link = /<a href="\/about"[^>]*>/.exec(render())![0];
    expect(link).toContain(' lang="uk"');
    expect(link.toLowerCase()).toContain('hreflang="uk"');
  });

  it('says its label in the language of the page', () => {
    expect(render({ locale: 'uk' })).toContain('aria-label="Мова"'); // uk-input
  });

  it('lists only the languages it was given, so an unpublished one never shows', () => {
    const html = render({ languages: [links[0], links[1]] });
    expect(html).not.toContain('Polski');
  });

  it('draws nothing with fewer than two languages, and nothing without any', () => {
    expect(render({ languages: [links[0]] })).toBe('');
    expect(render({ languages: undefined })).toBe('');
  });

  it('ignores a language that is not on the closed list and an address that is not safe', () => {
    const html = render({ languages: [links[0], { locale: 'xx', href: '/xx' }, { locale: 'en', href: 'javascript:alert(1)' }, { locale: 'pl', href: '//evil.test' }] });
    expect(html).not.toContain('xx');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('evil.test');
  });

  it('shows an example in the editor, where no site languages are known', () => {
    expect(render({ languages: undefined, editor: true })).toContain('English');
  });
});
