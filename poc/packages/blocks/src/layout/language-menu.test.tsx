// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Dialog } from '@base-ui/react/dialog';
import { PortalHost, usePortalContainer } from '../popup/portal-host';
import { LanguageMenu } from './language-menu';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LANGUAGES = [
  { locale: 'en', href: '/about' },
  { locale: 'uk', href: '/uk/about' },
  { locale: 'pl', href: '/pl/about' },
];

describe('LanguageMenu on the server', () => {
  const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<LanguageMenu languages={LANGUAGES} locale="en" {...props} />);

  it('draws the button that the page keeps, named for the current language, closed', () => {
    const out = html();
    expect(out).toMatch(/<button[^>]*aria-label="Language: English"/);
    expect(out).toMatch(/<button[^>]*aria-expanded="false"/);
    expect(out).not.toContain('role="dialog"');
  });

  it('keeps every language as a plain link in the HTML, in a hidden list that a screen reader skips', () => {
    const out = html();
    expect(out).toMatch(/<nav class="[^"]*links[^"]*" aria-label="Language" data-language-links="">/);
    expect(out).toContain('<a href="/about"');
    expect(out).toContain('>Українська</a>'); // uk-input
    expect(out).toContain('>Polski</a>');
    expect(out).toMatch(/<a href="\/uk\/about"[^>]*lang="uk"/);
    expect(out.toLowerCase()).toContain('hreflang="uk"');
    expect(out).not.toContain('<script');
  });

  it('shows the links instead of the button when script is off', () => {
    const css = /<noscript><style>(.*?)<\/style><\/noscript>/s.exec(html())![1]!;
    expect(css).toContain('[data-language-links][data-language-links]{display:block}');
    expect(css).toContain('[data-language-trigger][data-language-trigger]{display:none}');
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
    expect(html({ editor: true })).not.toContain('<button');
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
    document.getElementById('msf-portal')?.remove();
  });

  const mount = async (props: Record<string, unknown> = {}, withHost = true) => {
    await act(async () =>
      root.render(
        <>
          {withHost && <PortalHost />}
          <LanguageMenu languages={LANGUAGES} locale="en" {...props} />
        </>,
      ),
    );
  };
  const trigger = () => host.querySelector('button') as HTMLButtonElement | null;
  const popup = () => document.querySelector('[data-language-list]') as HTMLElement | null;
  const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));

  it('has the same button as the server drew, so nothing moves when the page goes live', async () => {
    // The browser does not draw the content of noscript, and writes the attribute name of a language in lower case.
    const normal = (markup: string) => markup.replace(/ (id|aria-controls)="[^"]*"/g, '').replace(/<noscript>.*?<\/noscript>/s, '<noscript></noscript>').replace(/hrefLang/g, 'hreflang');
    const server = renderToStaticMarkup(<LanguageMenu languages={LANGUAGES} locale="en" />);
    await mount({}, false);
    expect(normal(host.innerHTML)).toBe(normal(server));
  });

  it('is a closed button that names the current language, with the links still hidden for crawlers', async () => {
    await mount();
    expect(host.querySelector('nav[data-language-links]')).not.toBeNull();
    expect(trigger()!.getAttribute('aria-label')).toBe('Language: English');
    expect(trigger()!.getAttribute('aria-expanded')).toBe('false');
    expect(popup()).toBeNull();
  });

  it('opens the list of links in the popup host, and closes it with Escape, giving the focus back', async () => {
    await mount();
    await click(trigger()!);
    expect(popup()).not.toBeNull();
    expect(document.getElementById('msf-portal')!.contains(popup())).toBe(true);
    expect(host.contains(popup())).toBe(false);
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

  it('draws no list when the page has no popup host, and the links stay in the page', async () => {
    await mount({}, false);
    await click(trigger()!);
    expect(popup()).toBeNull();
    expect(host.querySelectorAll('nav[data-language-links] a')).toHaveLength(3);
  });

  describe('inside another popup', () => {
    function Outer() {
      const container = usePortalContainer();
      return (
        <Dialog.Root defaultOpen>
          <Dialog.Portal container={container}>
            <Dialog.Popup aria-label="Outer">
              <LanguageMenu languages={LANGUAGES} locale="en" />
              <button type="button" data-after="">After</button>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      );
    }
    const outer = () => document.querySelector('[aria-label="Outer"]');
    const wait = () => act(async () => new Promise((resolve) => setTimeout(resolve, 60)));
    const escape = () => act(async () => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));

    it('closes on Escape without closing the popup under it, and gives the focus back to its own button', async () => {
      await act(async () => root.render(<><PortalHost /><Outer /></>));
      await wait();
      expect(outer()).not.toBeNull();
      const button = outer()!.querySelector<HTMLButtonElement>('[data-language-trigger]')!;
      await click(button);
      await wait();
      expect(popup()).not.toBeNull();
      await escape();
      await wait();
      expect(popup()).toBeNull();
      expect(outer()).not.toBeNull();
      expect(document.activeElement).toBe(button);
    });

    it('choosing a language closes the list and leaves the outer popup to the page that opens', async () => {
      await act(async () => root.render(<><PortalHost /><Outer /></>));
      await wait();
      await click(outer()!.querySelector('[data-language-trigger]')!);
      await wait();
      const link = popup()!.querySelector('a[hreflang="uk"]')!;
      link.addEventListener('click', (e) => e.preventDefault());
      await click(link);
      await wait();
      expect(popup()).toBeNull();
      expect(outer()).not.toBeNull();
    });
  });
});
