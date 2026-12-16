// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LanguageMenu } from './language-menu';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LANGUAGES = [
  { locale: 'en', href: '/about' },
  { locale: 'uk', href: '/uk/about' },
  { locale: 'pl', href: '/pl/about' },
];

describe('LanguageMenu on the server', () => {
  const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<LanguageMenu languages={LANGUAGES} locale="en" {...props} />);

  it('draws the languages as plain links by name, so they are in the HTML and work without script', () => {
    const out = html();
    expect(out).toMatch(/^<nav [^>]*aria-label="Language"[^>]*><ul/);
    expect(out).toContain('<a href="/about"');
    expect(out).toContain('>Українська</a>'); // uk-input
    expect(out).toContain('>Polski</a>');
    expect(out).toMatch(/<a href="\/uk\/about"[^>]*lang="uk"/);
    expect(out.toLowerCase()).toContain('hreflang="uk"');
    expect(out).not.toContain('<script');
  });

  it('marks the current language', () => {
    expect(html().match(/aria-current/g)).toHaveLength(1);
  });

  it('draws nothing for fewer than two languages', () => {
    expect(html({ languages: [LANGUAGES[0]] })).toBe('');
    expect(html({ languages: [] })).toBe('');
  });

  it('keeps the plain list in the editor and never turns it into a menu', () => {
    expect(html({ editor: true })).toMatch(/^<nav/);
  });
});

describe('LanguageMenu in the browser', () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    host.className = 'theme-root';
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  const mount = async (props: Record<string, unknown> = {}) => {
    await act(async () => root.render(<LanguageMenu languages={LANGUAGES} locale="en" {...props} />));
  };
  const trigger = () => host.querySelector('button') as HTMLButtonElement | null;
  const popup = () => document.querySelector('[data-language-list]') as HTMLElement | null;
  const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));

  it('turns into a button that names the current language and the list, closed at first', async () => {
    await mount();
    expect(host.querySelector('a')).toBeNull();
    expect(trigger()!.getAttribute('aria-label')).toBe('Language: English');
    expect(trigger()!.getAttribute('aria-expanded')).toBe('false');
    expect(popup()).toBeNull();
  });

  it('opens the list of links within the page, and closes it with Escape, giving the focus back', async () => {
    await mount();
    await click(trigger()!);
    expect(popup()).not.toBeNull();
    expect(host.contains(popup())).toBe(true);
    expect([...popup()!.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/about', '/uk/about', '/pl/about']);
    expect(trigger()!.getAttribute('aria-expanded')).toBe('true');
    await act(async () => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(popup()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('closes when a language is chosen', async () => {
    await mount();
    await click(trigger()!);
    const link = popup()!.querySelector('a[hreflang="uk"]')!;
    link.addEventListener('click', (e) => e.preventDefault());
    await click(link);
    expect(popup()).toBeNull();
  });

  it('keeps its plain list in the editor', async () => {
    await mount({ editor: true });
    expect(host.querySelector('a')).not.toBeNull();
    expect(trigger()).toBeNull();
  });
});
