// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PortalHost } from '../popup/portal-host';
import { HeaderDrawer } from './header-drawer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS = [
  { label: 'Shop', href: '/catalog' },
  { label: 'About', href: '/about' },
];
const LANGUAGES = [
  { locale: 'en', href: '/about' },
  { locale: 'uk', href: '/uk/about' },
];
const CTA = { label: 'Order now', href: '/catalog' };

describe('HeaderDrawer', () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    host.setAttribute('data-site-header', '');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    document.documentElement.removeAttribute('style');
    document.body.removeAttribute('style');
    document.getElementById('msf-portal')?.remove();
  });

  const mount = async (props: Record<string, unknown> = {}) => {
    await act(async () =>
      root.render(
        <>
          <PortalHost />
          <HeaderDrawer items={ITEMS} languages={LANGUAGES} locale="en" cta={CTA} {...props} />
        </>,
      ),
    );
    return host.querySelector('button')!;
  };
  const dialog = () => document.querySelector('[role="dialog"]') as HTMLElement | null;
  const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  const press = (el: Element | Document, key: string) => act(async () => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));

  it('is a closed button with a translated name until it is used, and nothing of the panel is there', async () => {
    const button = await mount();
    expect(button.getAttribute('aria-label')).toBe('Open menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(dialog()).toBeNull();
    expect(host.textContent).not.toContain('Shop');
  });

  it('says its name in the language of the page', async () => {
    expect((await mount({ locale: 'uk' })).getAttribute('aria-label')).toBe('Відкрити меню'); // uk-input
  });

  it('opens with a click, and shows the menu, the languages and the button in the popup host, not inside the header', async () => {
    const button = await mount();
    await click(button);
    const panel = dialog()!;
    expect(panel).not.toBeNull();
    expect(document.getElementById('msf-portal')!.contains(panel)).toBe(true);
    expect(host.contains(panel)).toBe(false);
    expect(panel.getAttribute('aria-label')).toBe('Menu');
    expect(panel.querySelector('nav')!.getAttribute('aria-label')).toBe('Main menu');
    expect([...panel.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/catalog', '/about', '/about', '/uk/about', '/catalog']);
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('opens with the keyboard', async () => {
    const button = await mount();
    button.focus();
    await press(button, 'Enter');
    await click(button);
    expect(dialog()).not.toBeNull();
  });

  it('closes with Escape and gives the focus back to the button', async () => {
    const button = await mount();
    await click(button);
    await press(document.activeElement ?? document.body, 'Escape');
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes with a click outside of it', async () => {
    await mount();
    await click(host.querySelector('button')!);
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(dialog()).toBeNull();
  });

  it('closes when a link is followed, so the page that opens is not left under a panel', async () => {
    const button = await mount();
    await click(button);
    const link = dialog()!.querySelector('a[href="/about"]')!;
    link.addEventListener('click', (e) => e.preventDefault());
    await click(link);
    expect(dialog()).toBeNull();
  });

  it('closes with its own close button, which a screen reader can reach because the page behind it is inert', async () => {
    await mount();
    await click(host.querySelector('button')!);
    const close = dialog()!.querySelector('button[aria-label="Close menu"]')!;
    expect(close).not.toBeNull();
    await click(close);
    expect(dialog()).toBeNull();
  });

  it('keeps the focus inside the panel while it is open', async () => {
    await mount();
    await click(host.querySelector('button')!);
    expect(dialog()!.contains(document.activeElement)).toBe(true);
  });

  it('stops the page from scrolling while it is open, and lets it scroll again after', async () => {
    const button = await mount();
    await click(button);
    const locked = () => document.body.style.overflowY === 'hidden';
    expect(locked()).toBe(true);
    await press(document.activeElement ?? document.body, 'Escape');
    expect(locked()).toBe(false);
  });

  it('shows the menu only from the list it was given, as text, with an unsafe address left out', async () => {
    await mount({ items: [{ label: '<b>x</b>', href: '/x' }, { label: 'Bad', href: 'javascript:alert(1)' }], cta: undefined, languages: undefined });
    await click(host.querySelector('button')!);
    const panel = dialog()!;
    expect(panel.querySelector('b')).toBeNull();
    expect(panel.textContent).toContain('<b>x</b>');
    expect(panel.textContent).not.toContain('Bad');
    expect(panel.innerHTML).not.toContain('javascript:');
  });

  it('opens the button in a new tab, safely, only when it was asked to', async () => {
    await mount({ cta: { ...CTA, href: 'https://example.com/x', newTab: true } });
    await click(host.querySelector('button')!);
    const link = dialog()!.querySelector('a[href="https://example.com/x"]')!;
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('marks the current language and names every language to browsers', async () => {
    await mount();
    await click(host.querySelector('button')!);
    const uk = dialog()!.querySelector('a[hreflang="uk"]')!;
    expect(uk.getAttribute('lang')).toBe('uk');
    expect(dialog()!.querySelector('a[hreflang="en"]')!.getAttribute('aria-current')).toBe('true');
  });

  it('measures the bottom of the header every time the panel opens, so the panel sits right under it', async () => {
    const button = await mount();
    let bottom = 64;
    host.getBoundingClientRect = () => ({ bottom }) as DOMRect;
    const portal = document.getElementById('msf-portal')!;
    await click(button);
    expect(portal.style.getPropertyValue('--msf-header-bottom')).toBe('64px');
    await press(document.activeElement ?? document.body, 'Escape');
    bottom = 96;
    await click(button);
    expect(portal.style.getPropertyValue('--msf-header-bottom')).toBe('96px');
  });

  it('measures again when the window changes size while the panel is open', async () => {
    const button = await mount();
    let bottom = 64;
    host.getBoundingClientRect = () => ({ bottom }) as DOMRect;
    await click(button);
    bottom = 40;
    await act(async () => void window.dispatchEvent(new Event('resize')));
    expect(document.getElementById('msf-portal')!.style.getPropertyValue('--msf-header-bottom')).toBe('40px');
  });

  it('draws nothing when the page has no popup host, instead of falling back to the body', async () => {
    await act(async () => root.render(<HeaderDrawer items={ITEMS} locale="en" />));
    await click(host.querySelector('button')!);
    expect(dialog()).toBeNull();
  });
});
