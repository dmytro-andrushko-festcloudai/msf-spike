// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DICTIONARY } from '../i18n/dictionary';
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

  it('is a dialog with a name', async () => {
    await mount();
    expect(dialog()!.getAttribute('aria-label')).toBe(DICTIONARY.en.consentTitle);
    expect(dialog()!.textContent).toContain(DICTIONARY.en.consentText);
  });

  it('gives both buttons the same look', async () => {
    await mount();
    expect(button('Accept')!.className).toBe(button('Decline')!.className);
    expect(button('Accept')!.className).not.toBe('');
  });

  it.each(['en', 'uk', 'pl'] as const)('speaks the language of the page: %s', async (locale) => {
    await mount(locale);
    const messages = DICTIONARY[locale];
    expect(dialog()!.getAttribute('aria-label')).toBe(messages.consentTitle);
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

  it('sends nothing and loads nothing by itself', async () => {
    await mount();
    await click('Decline');
    expect(document.querySelectorAll('script')).toHaveLength(0);
    expect((window as { dataLayer?: unknown }).dataLayer).toBeUndefined();
    expect((window as { fbq?: unknown }).fbq).toBeUndefined();
  });
});
