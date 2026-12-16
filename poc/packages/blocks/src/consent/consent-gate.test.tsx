// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DICTIONARY } from '../i18n/dictionary';
import { analyticsMarker } from './analytics-templates';
import { ConsentGate } from './consent-gate';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const written: string[] = [];

async function mount(locale = 'en') {
  await act(async () => root.render(<ConsentGate locale={locale} />));
}
const dialog = () => host.querySelector('[role="dialog"]');
const button = (label: string) => Array.from(host.querySelectorAll('button')).find((b) => b.textContent === label) as HTMLButtonElement | undefined;
const click = (label: string) => act(async () => button(label)!.click());

beforeEach(() => {
  written.length = 0;
  for (const part of document.cookie.split(';')) document.cookie = `${part.split('=')[0]!.trim()}=; Max-Age=0; Path=/`;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  let proto = Object.getPrototypeOf(document) as object;
  while (!Object.getOwnPropertyDescriptor(proto, 'cookie')) proto = Object.getPrototypeOf(proto) as object;
  const real = Object.getOwnPropertyDescriptor(proto, 'cookie')!;
  vi.spyOn(document, 'cookie', 'set').mockImplementation((value: string) => {
    written.push(value);
    real.set!.call(document, value.replace('; Secure', ''));
  });
  vi.spyOn(document, 'cookie', 'get').mockImplementation(() => real.get!.call(document));
  written.length = 0;
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe('ConsentGate', () => {
  it('draws nothing on the server, so the page is the same for everyone and can be cached', () => {
    expect(renderToStaticMarkup(<ConsentGate locale="en" />)).toBe('');
  });

  it('asks once the page is live and no choice is stored', async () => {
    await mount();
    expect(dialog()).not.toBeNull();
    expect(button('Accept')).toBeDefined();
    expect(button('Decline')).toBeDefined();
    expect(button('Cookie settings')).toBeUndefined();
  });

  const nameOf = (el: Element) => el.getAttribute('aria-label') ?? document.getElementById(el.getAttribute('aria-labelledby')!)?.textContent;

  it('is a dialog with a name and a description', async () => {
    await mount();
    expect(nameOf(dialog()!)).toBe(DICTIONARY.en.consentTitle);
    expect(dialog()!.textContent).toContain(DICTIONARY.en.consentText);
    expect(document.getElementById(dialog()!.getAttribute('aria-describedby')!)?.textContent).toBe(DICTIONARY.en.consentText);
  });

  it('gives both buttons the same look', async () => {
    await mount();
    expect(button('Accept')!.className).toBe(button('Decline')!.className);
    expect(button('Accept')!.className).not.toBe('');
  });

  it.each(['en', 'uk', 'pl'] as const)('speaks the language of the page: %s', async (locale) => {
    await mount(locale);
    const messages = DICTIONARY[locale];
    expect(nameOf(dialog()!)).toBe(messages.consentTitle);
    expect(button(messages.accept)).toBeDefined();
    expect(button(messages.decline)).toBeDefined();
  });

  it('falls back to English for a language it has no words for', async () => {
    await mount('de');
    expect(button('Accept')).toBeDefined();
  });

  it('remembers Accept for the whole site, 180 days, same-site', async () => {
    await mount();
    await click('Accept');
    expect(written).toEqual(['msf_consent=granted; Path=/; Max-Age=15552000; SameSite=Lax']);
    expect(document.cookie).toContain('msf_consent=granted');
  });

  it('remembers Decline the same way', async () => {
    await mount();
    await click('Decline');
    expect(written).toEqual(['msf_consent=denied; Path=/; Max-Age=15552000; SameSite=Lax']);
  });

  it('marks the cookie Secure on https', async () => {
    const protocol = vi.spyOn(window.location, 'protocol', 'get').mockReturnValue('https:');
    await mount();
    await click('Accept');
    expect(written[0]).toMatch(/; Secure$/);
    protocol.mockRestore();
  });

  it.each(['Accept', 'Decline'])('hides the question after %s and leaves a way to change the choice', async (label) => {
    await mount();
    await click(label);
    expect(dialog()).toBeNull();
    expect(button('Cookie settings')).toBeDefined();
  });

  it('opens the question again from Cookie settings, and the new choice replaces the old one', async () => {
    await mount();
    await click('Accept');
    await click('Cookie settings');
    expect(dialog()).not.toBeNull();
    await click('Decline');
    expect(written.at(-1)).toContain('msf_consent=denied');
    expect(dialog()).toBeNull();
    expect(button('Cookie settings')).toBeDefined();
  });

  it('does not ask again for a visitor who has chosen, and keeps only the small button', async () => {
    document.cookie = 'msf_consent=denied; Path=/';
    written.length = 0;
    await mount();
    expect(dialog()).toBeNull();
    expect(button('Cookie settings')).toBeDefined();
    expect(written).toEqual([]);
  });

  it('treats any other cookie value as no choice', async () => {
    document.cookie = 'msf_consent=maybe; Path=/';
    await mount();
    expect(dialog()).not.toBeNull();
  });

  it('can be reached and left with the keyboard: focus goes to the dialog when it is reopened and back to the small button after', async () => {
    document.cookie = 'msf_consent=granted; Path=/';
    await mount();
    await click('Cookie settings');
    expect(host.contains(document.activeElement)).toBe(true);
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    await click('Decline');
    expect(document.activeElement).toBe(button('Cookie settings'));
  });

  describe('as a dialog that does not decide for the visitor', () => {
    const press = (target: Element | Document, key: string) =>
      act(async () => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      });

    it('puts the focus on the first button when it appears', async () => {
      await mount();
      await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(document.activeElement).toBe(button('Accept'));
    });

    it('stays open on Escape', async () => {
      await mount();
      await press(document.activeElement!, 'Escape');
      await press(document, 'Escape');
      expect(dialog()).not.toBeNull();
      expect(written).toEqual([]);
    });

    it('stays open on a click or a press outside, and the page behind stays usable', async () => {
      const outside = document.createElement('button');
      outside.textContent = 'Page';
      document.body.append(outside);
      await mount();
      await act(async () => {
        outside.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        outside.click();
      });
      expect(dialog()).not.toBeNull();
      expect(outside.getAttribute('aria-hidden')).toBeNull();
      expect(outside.closest('[inert]')).toBeNull();
      outside.remove();
    });

    it('moves the focus to the first button each time it is shown again, and back to Cookie settings after a choice', async () => {
      document.cookie = 'msf_consent=granted; Path=/';
      await mount();
      expect(button('Cookie settings')).toBeDefined();
      await click('Cookie settings');
      expect(document.activeElement).toBe(button('Accept'));
      await click('Accept');
      expect(document.activeElement).toBe(button('Cookie settings'));
    });

    it('loads the tracking scripts only after the visitor chose Accept', async () => {
      const marker = document.createElement('div');
      for (const [name, value] of Object.entries(analyticsMarker({ ga4Id: 'G-TEST123456' }))) marker.setAttribute(name, value);
      document.body.append(marker);
      await mount();
      expect(document.querySelectorAll('script')).toHaveLength(0);
      await click('Accept');
      expect(document.querySelectorAll('script[src*="googletagmanager"]').length).toBeGreaterThan(0);
      document.querySelectorAll('script, [data-msf-analytics]').forEach((el) => el.remove());
      delete (window as { dataLayer?: unknown }).dataLayer;
      delete (window as { __msfLoaded?: unknown }).__msfLoaded;
    });
  });

  it('sends nothing and loads nothing by itself', async () => {
    await mount();
    await click('Decline');
    expect(document.querySelectorAll('script')).toHaveLength(0);
    expect((window as { dataLayer?: unknown }).dataLayer).toBeUndefined();
    expect((window as { fbq?: unknown }).fbq).toBeUndefined();
  });
});
